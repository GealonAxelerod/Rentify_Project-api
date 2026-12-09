using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Rentify_Project_api.Controllers;
using Rentify_Project_api.Data;
using Rentify_Project_api.Models;
using Rentify_Project_api.Services;
using Xunit;

namespace BackendApi.Tests;

public class CategoryMatchingTests
{
    private static AppDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public void ResolveCategory_MatchesSingularTitleToPluralCategory_WhenCategoryIdIsNull()
    {
        var chalets = new Category { CategoryId = 1, CategoryName = "Chalets" };
        var categories = new[] { chalets };

        var matching = new Listing { ListingId = 10, Title = "Beachfront Chalet — Test Unit", Status = "active" };
        var nonMatching = new Listing { ListingId = 11, Title = "Soccer ball", Status = "active" };

        Assert.Equal(1, CategoryMatcher.ResolveCategoryId(matching, categories));
        Assert.Null(CategoryMatcher.ResolveCategoryId(nonMatching, categories));
    }

    [Fact]
    public void ResolveCategory_RespectsExplicitCategoryId()
    {
        var chalets = new Category { CategoryId = 1, CategoryName = "Chalets" };
        var outdoor = new Category { CategoryId = 2, CategoryName = "Outdoor" };
        var categories = new[] { chalets, outdoor };

        var listing = new Listing
        {
            ListingId = 20,
            Title = "Beachfront Chalet — Test Unit",
            CategoryId = 2,
            Status = "active"
        };

        Assert.Equal(2, CategoryMatcher.ResolveCategoryId(listing, categories));
    }

    [Fact]
    public async Task CategoriesController_GetAll_CountsMatchedUncategorizedAndExplicitListings()
    {
        using var db = CreateDbContext();
        var owner = new User { UserId = 1, Email = "owner@test.com", PasswordHash = "hash", CreatedAt = DateTime.UtcNow };
        var chalets = new Category { CategoryId = 1, CategoryName = "Chalets", Description = "Seasonal chalet stays" };
        db.Users.Add(owner);
        db.Categories.Add(chalets);
        db.Listings.AddRange(
            new Listing { ListingId = 1, Title = "Beachfront Chalet — Test Unit", OwnerUserId = 1, Status = "active", CreatedAt = DateTime.UtcNow },
            new Listing { ListingId = 2, Title = "Soccer ball", OwnerUserId = 1, Status = "active", CreatedAt = DateTime.UtcNow },
            new Listing { ListingId = 3, Title = "Rejected Chalet", OwnerUserId = 1, Status = "rejected", CreatedAt = DateTime.UtcNow }
        );
        await db.SaveChangesAsync();

        var controller = new CategoriesController(db);
        var result = await controller.GetAll() as OkObjectResult;
        Assert.NotNull(result);

        var items = Assert.IsAssignableFrom<IEnumerable<object>>(result!.Value);
        var first = Assert.Single(items);
        var itemCountProp = first.GetType().GetProperty("ItemCount");
        Assert.NotNull(itemCountProp);
        Assert.Equal(1, (int)itemCountProp!.GetValue(first)!);
    }
}
