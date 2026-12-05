using Ardalis.Specification.EntityFrameworkCore;

namespace DatabaseContext;

public sealed class AppRepository<T>(MainDatabaseContext dbContext) : RepositoryBase<T>(dbContext) where T : class;