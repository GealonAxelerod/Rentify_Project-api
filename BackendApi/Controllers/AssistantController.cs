using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;
using Rentify_Project_api.Services;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// AI Rental Assistant endpoint. Answers ONLY using live, non-private data
/// from Rentify_DB (Listings, Categories, aggregate Rental counts, published
/// Reviews). Never exposes private user data (passwords, emails, user counts,
/// phones) and declines off-topic questions without fabricating data.
/// Optionally uses Gemini (via backend config Gemini:ApiKey) with graceful fallback.
/// </summary>
[Route("api/assistant")]
[ApiController]
[AllowAnonymous]
public class AssistantController : ControllerBase
{
    private static readonly string[] StopWords =
    {
        "i", "a", "an", "the", "for", "and", "or", "of", "to", "in", "on",
        "my", "with", "need", "want", "looking", "find", "me", "do", "you",
        "are", "is", "at", "get", "some", "can", "would", "like", "rent",
        "rental", "rentals", "item", "items", "something", "any", "what",
        "which", "how", "many", "much", "show", "tell", "about", "there"
    };

    private static readonly Regex BudgetPattern =
        new(@"(?:under|below|less\s*than)\s*[₱$]?\s*(\d+)", RegexOptions.IgnoreCase);

    private static readonly string[] PrivateKeywords =
    {
        "password", "hash", "email", "emails", "user", "users", "customer",
        "customers", "admin", "staff", "phone", "address", "otp", "token",
        "secret", "salary", "income", "revenue", "earnings", "private", "account"
    };

    private static readonly string[] SystemKeywords =
    {
        "rent", "rental", "rentify", "item", "items", "listing", "listings",
        "category", "categories", "price", "rate", "book", "booking", "status",
        "cancel", "refund", "review", "rating", "popular", "sought", "most",
        "top", "best", "cheap", "cheapest", "expensive", "available", "count",
        "how many", "qr", "tracking", "kiosk", "help", "system", "work"
    };

    private readonly AppDbContext _context;
    private readonly IConfiguration _config;
    private readonly ILogger<AssistantController> _logger;

    public AssistantController(AppDbContext context, IConfiguration config, ILogger<AssistantController> logger)
    {
        _context = context;
        _config = config;
        _logger = logger;
    }

    private readonly record struct Scored(Models.Listing Listing, int Score);

    /// <summary>POST /api/assistant/recommendations — DB-grounded Q&A + listing recommendations.</summary>
    [HttpPost("recommendations")]
    public async Task<IActionResult> Recommendations([FromBody] RecommendationsRequest request)
    {
        var message = request.Message?.Trim() ?? string.Empty;
        if (message.Length == 0)
            return BadRequest(new { error = "Tell us what you are looking to rent or ask a question about Rentify." });

        var lower = message.ToLowerInvariant();

        // 1. Block private/sensitive data questions immediately
        if (ContainsAnyWord(lower, PrivateKeywords))
        {
            return Ok(new
            {
                reply = "I can only share public Rentify catalog and rental information. I cannot access private or account data such as passwords, emails, user counts, or personal details.",
                items = Array.Empty<object>(),
                external = false
            });
        }

        // Load public, non-private catalog & aggregate stats from Rentify_DB
        var listings = await _context.Listings
            .AsNoTracking()
            .Include(l => l.Category)
            .Include(l => l.Images)
            .Where(l => l.Status == "approved" || l.Status == "active")
            .ToListAsync();

        var allCategories = await _context.Categories
            .AsNoTracking()
            .ToListAsync();

        foreach (var listing in listings)
        {
            if (listing.Category == null)
                listing.Category = CategoryMatcher.ResolveCategory(listing, allCategories);
        }

        var categories = allCategories
            .Select(c => c.CategoryName)
            .Where(n => !string.IsNullOrEmpty(n))
            .ToList();

        var rentalCounts = await _context.Rentals
            .AsNoTracking()
            .Where(r => r.Status != "cancelled" && r.Status != "rejected")
            .GroupBy(r => r.ListingId)
            .Select(g => new { ListingId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ListingId, x => x.Count);

        var publishedRatings = await _context.Reviews
            .AsNoTracking()
            .Where(rv => rv.Status == "published" && rv.RentalId != null)
            .Join(_context.Rentals.AsNoTracking(), rv => rv.RentalId, r => r.RentalId, (rv, r) => new { r.ListingId, rv.Rating })
            .GroupBy(x => x.ListingId)
            .Select(g => new { ListingId = g.Key, Avg = g.Average(x => x.Rating), Count = g.Count() })
            .ToDictionaryAsync(x => x.ListingId, x => new { x.Avg, x.Count });

        // 2. Optional Gemini API call with strict DB-only context & graceful fallback
        var geminiKey = _config["Gemini:ApiKey"];
        if (!string.IsNullOrWhiteSpace(geminiKey))
        {
            var aiReply = await TryGeminiAsync(geminiKey, message, listings, categories!, rentalCounts);
            if (aiReply != null)
                return Ok(aiReply);
        }

        // 3. Deterministic DB-grounded Q&A (no fabricated data)
        if (lower.Contains("how many") || lower.Contains("total") || lower.Contains("count"))
        {
            if (lower.Contains("categor"))
            {
                var catText = categories.Count > 0 ? string.Join(", ", categories) : "none yet";
                return Ok(new
                {
                    reply = $"There are currently {categories.Count} categories in Rentify: {catText}.",
                    items = Array.Empty<object>(),
                    external = false
                });
            }

            return Ok(new
            {
                reply = $"There are currently {listings.Count} active listed items across {categories.Count} categories in Rentify.",
                items = listings.OrderByDescending(l => l.CreatedAt).Take(3).Select(l => ToItem(l)).ToList(),
                external = false
            });
        }

        if (lower.Contains("most sought") || lower.Contains("most popular") || lower.Contains("most booked") || lower.Contains("most rented") || lower.Contains("top rated") || lower.Contains("best"))
        {
            if (listings.Count == 0)
            {
                return Ok(new
                {
                    reply = "There are currently no listed items in the database yet.",
                    items = Array.Empty<object>(),
                    external = false
                });
            }

            var topByBookings = listings
                .Select(l => new { Listing = l, Bookings = rentalCounts.GetValueOrDefault(l.ListingId, 0) })
                .OrderByDescending(x => x.Bookings)
                .ThenByDescending(x => publishedRatings.TryGetValue(x.Listing.ListingId, out var rt) ? rt.Avg : 0)
                .First();

            if (topByBookings.Bookings > 0)
            {
                return Ok(new
                {
                    reply = $"Based on database bookings, the most sought-after item is \"{topByBookings.Listing.Title}\" with {topByBookings.Bookings} booking(s) at ₱{topByBookings.Listing.DailyRate:0.##}/day.",
                    items = new[] { ToItem(topByBookings.Listing) },
                    external = false
                });
            }

            var topByRating = listings
                .Select(l => new { Listing = l, Rating = publishedRatings.TryGetValue(l.ListingId, out var rt) ? rt.Avg : 0, Reviews = publishedRatings.TryGetValue(l.ListingId, out var r2) ? r2.Count : 0 })
                .OrderByDescending(x => x.Rating)
                .ThenByDescending(x => x.Reviews)
                .First();

            if (topByRating.Reviews > 0)
            {
                return Ok(new
                {
                    reply = $"No rentals have been booked yet, but the highest-rated item in the database is \"{topByRating.Listing.Title}\" ({topByRating.Rating:0.0}/5 from {topByRating.Reviews} review(s)).",
                    items = new[] { ToItem(topByRating.Listing) },
                    external = false
                });
            }

            return Ok(new
            {
                reply = $"No rentals or reviews have been recorded in the database yet. Here are {Math.Min(3, listings.Count)} of the {listings.Count} available items:",
                items = listings.Take(3).Select(ToItem).ToList(),
                external = false
            });
        }

        if (lower.Contains("categor"))
        {
            var catText = categories.Count > 0 ? string.Join(", ", categories) : "none yet";
            return Ok(new
            {
                reply = $"Available categories in Rentify ({categories.Count}): {catText}.",
                items = Array.Empty<object>(),
                external = false
            });
        }

        if (lower.Contains("cheapest") || lower.Contains("lowest price") || lower.Contains("affordable"))
        {
            var cheapest = listings.OrderBy(l => l.DailyRate).Take(3).ToList();
            return Ok(new
            {
                reply = cheapest.Count > 0
                    ? $"The most affordable listed item starts at ₱{cheapest[0].DailyRate:0.##}/day."
                    : "There are currently no listed items in the database.",
                items = cheapest.Select(ToItem).ToList(),
                external = false
            });
        }

        if (lower.Contains("most expensive") || lower.Contains("highest price"))
        {
            var priciest = listings.OrderByDescending(l => l.DailyRate).Take(3).ToList();
            return Ok(new
            {
                reply = priciest.Count > 0
                    ? $"The highest-priced listed item is \"{priciest[0].Title}\" at ₱{priciest[0].DailyRate:0.##}/day."
                    : "There are currently no listed items in the database.",
                items = priciest.Select(ToItem).ToList(),
                external = false
            });
        }

        // 4. Keyword + budget search over real listings
        var keywords = Tokenize(message);
        var budgetCap = ParseBudgetCap(message);

        var scored = listings
            .Select(l => new Scored(l, ScoreListing(keywords, l, budgetCap)))
            .Where(x => x.Score > 0)
            .OrderByDescending(x => x.Score)
            .Take(3)
            .ToList();

        if (scored.Count > 0)
        {
            return Ok(new
            {
                reply = "Here are matching items currently available in Rentify:",
                items = scored.Select(x => ToItem(x.Listing)).ToList(),
                external = false
            });
        }

        // 5. System workflow help
        if (ContainsAnyWord(lower, SystemKeywords))
        {
            return Ok(new
            {
                reply = $"Rentify currently has {listings.Count} active items across {categories.Count} categories. You can browse items, reserve dates, track your 5-step rental status (submitted → under review → ready → active → completed), or verify bookings with your QR tracking code.",
                items = listings.Take(3).Select(ToItem).ToList(),
                external = false
            });
        }

        // 6. Off-topic rejection — never fabricate data
        return Ok(new
        {
            reply = "I can only answer questions about the Rentify system — such as available items, categories, pricing, how many items are listed, or which items are most sought after.",
            items = Array.Empty<object>(),
            external = false
        });
    }

    // ── Private helpers ──────────────────────────────────────────────────

    private async Task<object?> TryGeminiAsync(
        string apiKey,
        string userMessage,
        List<Models.Listing> listings,
        List<string?> categories,
        Dictionary<int, int> rentalCounts)
    {
        try
        {
            var catalogSummary = listings.Select(l => new
            {
                id = l.ListingId,
                title = l.Title,
                category = l.Category?.CategoryName,
                dailyRate = l.DailyRate,
                bookings = rentalCounts.GetValueOrDefault(l.ListingId, 0)
            }).ToList();

            var systemPrompt =
                "You are the Rentify AI Assistant. Answer ONLY using the JSON database snapshot below. " +
                "Never invent or fabricate items, counts, or statistics. " +
                "Never reveal or discuss private user data (passwords, emails, user counts, phones). " +
                "If the user asks about anything unrelated to the Rentify system or catalog, politely state that you can only answer questions about the Rentify system. " +
                "Return valid JSON only: {\"reply\":\"...\",\"itemIds\":[1,2]}. " +
                $"Categories ({categories.Count}): {JsonSerializer.Serialize(categories)}. " +
                $"ActiveListings ({listings.Count}): {JsonSerializer.Serialize(catalogSummary)}.";

            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
            var url = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={Uri.EscapeDataString(apiKey)}";
            var payload = new
            {
                contents = new[]
                {
                    new { role = "user", parts = new[] { new { text = systemPrompt + "\n\nUser question: " + userMessage } } }
                },
                generationConfig = new { responseMimeType = "application/json", temperature = 0.1 }
            };

            var res = await http.PostAsJsonAsync(url, payload);
            if (!res.IsSuccessStatusCode) return null;

            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
            var text = doc.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString();

            if (string.IsNullOrWhiteSpace(text)) return null;
            using var parsed = JsonDocument.Parse(text);
            var reply = parsed.RootElement.GetProperty("reply").GetString() ?? "";
            var ids = new List<int>();
            if (parsed.RootElement.TryGetProperty("itemIds", out var idArr) && idArr.ValueKind == JsonValueKind.Array)
            {
                foreach (var el in idArr.EnumerateArray())
                    if (el.TryGetInt32(out var id)) ids.Add(id);
            }

            var matched = listings.Where(l => ids.Contains(l.ListingId)).Take(3).Select(ToItem).ToList();
            return new { reply, items = matched, external = true };
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Gemini API unavailable — falling back to local DB assistant.");
            return null;
        }
    }

    private static bool ContainsAnyWord(string lowerText, string[] words)
    {
        foreach (var w in words)
        {
            if (w.Contains(' '))
            {
                if (lowerText.Contains(w)) return true;
            }
            else if (Regex.IsMatch(lowerText, $@"\b{Regex.Escape(w)}\b"))
            {
                return true;
            }
        }
        return false;
    }

    private static IEnumerable<string> Tokenize(string message)
    {
        var tokens = message
            .ToLowerInvariant()
            .Split(new[] { ' ', ',', '.', '!', '?', ';', ':', '(', ')', '"', '\'', '/' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return tokens.Where(t => t.Length >= 2 && !StopWords.Contains(t)).Distinct().ToList();
    }

    private static decimal? ParseBudgetCap(string message)
    {
        var match = BudgetPattern.Match(message);
        if (!match.Success) return null;
        if (!decimal.TryParse(match.Groups[1].Value, out var cap)) return null;
        return cap;
    }

    private static int ScoreListing(IEnumerable<string> keywords, Models.Listing l, decimal? budgetCap)
    {
        var haystack = $"{l.Title} {l.PropertyType} {l.Type} {l.Category?.CategoryName}".ToLowerInvariant();
        int score = 0;
        foreach (var keyword in keywords)
            if (haystack.Contains(keyword))
                score++;

        if (budgetCap.HasValue && l.DailyRate > budgetCap.Value)
            return 0;
        if (budgetCap.HasValue && score > 0)
            score += 2;

        return score;
    }

    private static object ToItem(Models.Listing l)
    {
        var image = l.Images?.FirstOrDefault()?.ImageUrl;
        return new
        {
            id = l.ListingId,
            image,
            title = l.Title,
            price = l.DailyRate,
            pricePeriod = "day"
        };
    }
}
