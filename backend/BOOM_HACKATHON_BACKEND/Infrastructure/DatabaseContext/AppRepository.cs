using Ardalis.Specification.EntityFrameworkCore;
using BOOM_HACKATHON_BACKEND.Domain.Entities;

namespace BOOM_HACKATHON_BACKEND.Infrastructure;

public sealed class AppRepository<T>(MainDatabaseContext dbContext) : RepositoryBase<T>(dbContext) where T : class;
