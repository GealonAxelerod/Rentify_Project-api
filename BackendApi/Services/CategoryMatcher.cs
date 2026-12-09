using System.Text.RegularExpressions;
using Rentify_Project_api.Models;

namespace Rentify_Project_api.Services;

/// <summary>
/// Resolves a listing's effective category. Explicit <see cref="Listing.CategoryId"/>
/// always wins; when a listing was created without a category (e.g. legacy or
/// admin/staff quick-add rows), its <see cref="Listing.PropertyType"/> and
/// <see cref="Listing.Title"/> are matched against existing category names
/// (handling singular/plural variants such as "Chalet" and "Chalets").
/// </summary>
public static class CategoryMatcher
{
    private static readonly Regex WordPattern = new(@"[a-z0-9]+", RegexOptions.Compiled);

    public static Category? ResolveCategory(Listing listing, IReadOnlyCollection<Category> categories)
    {
        if (listing == null || categories == null || categories.Count == 0)
            return null;

        if (listing.CategoryId != null)
        {
            return categories.FirstOrDefault(c => c.CategoryId == listing.CategoryId.Value)
                ?? listing.Category;
        }

        if (listing.Category != null)
            return listing.Category;

        return MatchByText(listing.PropertyType, categories)
            ?? MatchByText(listing.Title, categories);
    }

    public static int? ResolveCategoryId(Listing listing, IReadOnlyCollection<Category> categories)
        => ResolveCategory(listing, categories)?.CategoryId ?? listing?.CategoryId;

    public static Category? MatchByText(string? text, IReadOnlyCollection<Category> categories)
    {
        if (string.IsNullOrWhiteSpace(text) || categories == null || categories.Count == 0)
            return null;

        var tokens = Tokenize(text);
        if (tokens.Count == 0)
            return null;

        foreach (var category in categories.OrderBy(c => c.CategoryId))
        {
            if (string.IsNullOrWhiteSpace(category.CategoryName))
                continue;

            var variants = BuildVariants(category.CategoryName);
            if (variants.Any(v => tokens.Contains(v)))
                return category;

            // Also support multi-word category names (e.g., "Beach Chalets")
            var catTokens = Tokenize(category.CategoryName);
            if (catTokens.Count > 1 && catTokens.All(ct => tokens.Contains(ct)))
                return category;
        }

        return null;
    }

    private static HashSet<string> Tokenize(string text)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (Match match in WordPattern.Matches(text.ToLowerInvariant()))
        {
            set.Add(match.Value);
        }
        return set;
    }

    private static HashSet<string> BuildVariants(string categoryName)
    {
        var variants = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (Match match in WordPattern.Matches(categoryName.ToLowerInvariant()))
        {
            var word = match.Value;
            if (word.Length == 0) continue;
            variants.Add(word);

            if (word.EndsWith("ies", StringComparison.Ordinal) && word.Length > 4)
            {
                variants.Add(word[..^3] + "y");
            }
            else if (word.EndsWith("es", StringComparison.Ordinal) && word.Length > 3)
            {
                variants.Add(word[..^2]);
                variants.Add(word[..^1]);
            }
            else if (word.EndsWith('s') && word.Length > 3)
            {
                variants.Add(word[..^1]);
            }
            else if (word.Length > 2)
            {
                variants.Add(word + "s");
            }
        }
        return variants;
    }
}
