FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY BackendApi/Rentify_Project-api.csproj BackendApi/
RUN dotnet restore BackendApi/Rentify_Project-api.csproj
COPY BackendApi/ BackendApi/
WORKDIR /src/BackendApi
RUN dotnet publish Rentify_Project-api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
COPY --from=build /app/publish .
RUN mkdir -p /app/wwwroot/uploads/listings
ENTRYPOINT ["dotnet", "Rentify_Project-api.dll"]
