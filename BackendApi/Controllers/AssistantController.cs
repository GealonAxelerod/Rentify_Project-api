using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Data;
using Rentify_Project_api.DTO.Incoming;

namespace Rentify_Project_api.Controllers;

/// <summary>
/// Rental assistant recommendations (the chat box on the listings page).
/// Real mode replaces the frontend mock: the message is tokenized, scored
/// against approved listings (title + category + type), and the top 3 are
/// returned with the same { reply, items, external: false } shape the
/// frontend parses. Anonymous on purpose — listings are public data and
/// the assistant renders for guests too.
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
        "rental", "rentals", "item", "items", "something", "any"
    };

    private static readonly System.Text.RegularExpressions.Regex BudgetPattern =
        new(@"(?:under|below|less\s*than)\s*\$?\s*(\d+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase);

    private readonly AppDbContext _context;

    public AssistantController(AppDbContext context) => _context = context;

    private readonly record struct Scored(Models.Listing Listing, int Score);

    /// <summary>POST /api/assistant/recommendations — keyword + budget match over approved listings.</summary>
    [HttpPost("recommendations")]
    public async Task<IActionResult> Recommendations([FromBody] RecommendationsRequest request)
    {
        var message = request.Message?.Trim() ?? string.Empty;
        if (message.Length == 0)
            return BadRequest(new { error = "Tell us what you are looking to rent" });

        var keywords = Tokenize(message);
        var budgetCap = ParseBudgetCap(message);

        var candidates = await _context.Listings
            .AsNoTracking()
            .Include(l => l.Category)
            .Include(l => l.Images)
            .Where(l => l.Status == "approved")
            .ToListAsync();

        var scored = candidates
            .Select(l => new Scored(l, ScoreListing(keywords, l, budgetCap)))
            .Where(x => x.Score > 0)
            .OrderByDescending(x => x.Score)
            .Take(3)
            .ToList();

        if (scored.Count == 0)
        {
            // Fallback: the most recent approved listings, mirroring the mock.
            scored = candidates
                .OrderByDescending(l => l.CreatedAt)
                .Take(3)
                .Select(l => new Scored(l, 0))
                .ToList();
            return Ok(new
            {
                reply = "I could not find an exact match, but these popular rentals may help.",
                items = scored.Select(ToItem).ToList(),
                external = false
            });
        }

        return Ok(new
        {
            reply = "Here are a few listings that may fit what you need.",
            items = scored.Select(ToItem).ToList(),
            external = false
        });
    }

    // ── Private helpers ──────────────────────────────────────────────────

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

        // A budget cap is a hard filter, not just a score signal.
        if (budgetCap.HasValue && l.DailyRate > budgetCap.Value)
            return 0;
        if (budgetCap.HasValue)
            score += 2;

        return score;
    }

    private static object ToItem(Scored x)
    {
        var l = x.Listing;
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
