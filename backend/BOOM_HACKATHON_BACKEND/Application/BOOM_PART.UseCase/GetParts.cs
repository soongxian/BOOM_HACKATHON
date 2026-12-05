using System.Text.Json.Serialization;
using Ardalis.Specification;
using Domain.Entities;
using MediatR;

namespace BOOM_PART.UseCase;

public sealed record GetPartsQuery(Guid? PartId, string? Name, string? PartType) : IRequest<IReadOnlyList<PART_DTO>>;

public sealed class PART_DTO
{
    [JsonPropertyName("part_id")] public Guid PART_ID { get; init; }
    [JsonPropertyName("name")] public string NAME { get; init; } = string.Empty;
    [JsonPropertyName("part_type")] public string PART_TYPE { get; init; } = string.Empty;
    [JsonPropertyName("uom")] public string UOM { get; init; } = string.Empty;
    [JsonPropertyName("current_revision")] public string CURRENT_REVISION { get; init; } = string.Empty;

    [JsonPropertyName("standard_lot_size")]
    public int STANDARD_LOT_SIZE { get; init; }

    [JsonPropertyName("unit_price")] public decimal? UNIT_PRICE { get; init; }

    [JsonPropertyName("current_standard_cost")]
    public decimal CURRENT_STANDARD_COST { get; init; }

    [JsonPropertyName("updated_at")] public DateTime UPDATED_AT { get; init; }
}

public sealed class GetPartsHandler(IRepositoryBase<PART> repository)
    : IRequestHandler<GetPartsQuery, IReadOnlyList<PART_DTO>>
{
    public async Task<IReadOnlyList<PART_DTO>> Handle(GetPartsQuery query, CancellationToken cancellationToken)
    {
        var parts = await repository.ListAsync(cancellationToken);
        return parts
            .Where(part => query.PartId is null || part.PART_ID == query.PartId)
            .Where(part => string.IsNullOrWhiteSpace(query.Name) ||
                           part.NAME.Contains(query.Name.Trim(), StringComparison.OrdinalIgnoreCase))
            .Where(part => string.IsNullOrWhiteSpace(query.PartType) || string.Equals(part.PART_TYPE,
                query.PartType.Trim(), StringComparison.OrdinalIgnoreCase))
            .Select(part => new PART_DTO
            {
                PART_ID = part.PART_ID,
                NAME = part.NAME,
                PART_TYPE = part.PART_TYPE,
                UOM = part.UOM,
                CURRENT_REVISION = part.CURRENT_REVISION,
                STANDARD_LOT_SIZE = part.STANDARD_LOT_SIZE,
                UNIT_PRICE = part.UNIT_PRICE,
                CURRENT_STANDARD_COST = part.CURRENT_STANDARD_COST,
                UPDATED_AT = part.UPDATED_AT
            })
            .ToArray();
    }
}