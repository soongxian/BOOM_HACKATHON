using System.Text.Json;

namespace BOOM_PIPELINE.UseCase;

public static class SuggestionEnricher
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static List<ValueSuggestion> Create(BomNode baseline, BomNode proposed)
    {
        var suggestions = new List<ValueSuggestion>();
        decimal? proposedCost = null;
        var baselineById = Flatten(baseline).Where(node => !string.IsNullOrWhiteSpace(node.PartId))
            .GroupBy(node => node.PartId!, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        foreach (var node in Flatten(proposed))
        {
            if (string.IsNullOrWhiteSpace(node.PartId) ||
                !baselineById.TryGetValue(node.PartId, out var oldNode)) continue;
            if (node.Type == "BUY" && node.UnitPrice is > 1 && oldNode.UnitPrice is { } oldPrice &&
                node.UnitPrice > oldPrice)
                AddSuggestion(node.PartId, "unit_price", node.UnitPrice, oldPrice, copy => copy.UnitPrice = oldPrice);
            if (node.Warehouse is { } warehouse && oldNode.Warehouse is { } oldWarehouse &&
                warehouse.StorageDays > 14 && oldWarehouse.StorageDays < warehouse.StorageDays)
                AddSuggestion(node.PartId, "warehouse.storage_days", warehouse.StorageDays, oldWarehouse.StorageDays,
                    copy => copy.Warehouse!.StorageDays = oldWarehouse.StorageDays);
            if (node.Logistics is { } logistics && oldNode.Logistics is { } oldLogistics)
            {
                if (logistics.FreightMode is "AIR" or "EXPRESS")
                    AddSuggestion(node.PartId, "logistics.freight_mode", logistics.FreightMode, "SEA",
                        copy => copy.Logistics!.FreightMode = "SEA");
                if (oldLogistics.FreightCostPerShipment is { } oldFreight &&
                    logistics.FreightCostPerShipment > oldFreight * 1.1m)
                    AddSuggestion(node.PartId, "logistics.freight_cost_per_shipment", logistics.FreightCostPerShipment,
                        oldFreight, copy => copy.Logistics!.FreightCostPerShipment = oldFreight);
            }
        }

        return suggestions.Where(item => item.EstimatedDeltaPerUnit < -0.005m)
            .OrderBy(item => item.EstimatedDeltaPerUnit).Take(5).ToList();

        void AddSuggestion(string? entityId, string field, object? current, object? suggested, Action<BomNode> apply)
        {
            var clone = JsonSerializer.Deserialize<BomNode>(JsonSerializer.Serialize(proposed, JsonOptions),
                JsonOptions)!;
            var target = Flatten(clone).FirstOrDefault(candidate =>
                string.Equals(candidate.PartId, entityId, StringComparison.Ordinal));
            if (target is null) return;
            apply(target);
            proposedCost ??= Costing.Total(proposed);
            var estimated = Costing.Total(clone) - proposedCost.Value;
            suggestions.Add(new ValueSuggestion
            {
                EntityId = entityId!, Field = field, CurrentValue = current, SuggestedValue = suggested,
                EstimatedDeltaPerUnit = decimal.Round(estimated, 2, MidpointRounding.AwayFromZero),
                Patch = new Dictionary<string, object?> { [field] = suggested }
            });
        }
    }

    private static IEnumerable<BomNode> Flatten(BomNode root)
    {
        var stack = new Stack<BomNode>();
        stack.Push(root);
        while (stack.TryPop(out var node))
        {
            yield return node;
            foreach (var child in node.Children ?? []) stack.Push(child);
        }
    }
}
