namespace BOOM_PIPELINE.UseCase;

public static class Costing
{
    private sealed record MaterialLine(decimal Quantity, decimal UnitCost);

    private sealed record RoutingLine(decimal Labor, decimal Machine);

    private sealed class Breakdown
    {
        public Dictionary<string, MaterialLine> Materials { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, RoutingLine> Routing { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, decimal> Warehouse { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, decimal> Logistics { get; } = new(StringComparer.Ordinal);

        public decimal Total => Materials.Values.Sum(line => line.Quantity * line.UnitCost) +
                                Routing.Values.Sum(line => line.Labor + line.Machine) + Warehouse.Values.Sum() +
                                Logistics.Values.Sum();
    }

    public static CostResult Compare(BomNode baseline, BomNode proposed)
    {
        var oldLines = Calculate(baseline);
        var newLines = Calculate(proposed);
        decimal price = 0, usage = 0, labor = 0, machine = 0, warehouse = 0, logistics = 0, structural = 0;

        foreach (var key in oldLines.Materials.Keys.Union(newLines.Materials.Keys, StringComparer.Ordinal))
        {
            var oldLine = oldLines.Materials.GetValueOrDefault(key);
            var newLine = newLines.Materials.GetValueOrDefault(key);
            if (oldLine is null) structural += newLine!.Quantity * newLine.UnitCost;
            else if (newLine is null) structural -= oldLine.Quantity * oldLine.UnitCost;
            else
            {
                price += (newLine.UnitCost - oldLine.UnitCost) * newLine.Quantity;
                usage += (newLine.Quantity - oldLine.Quantity) * oldLine.UnitCost;
            }
        }

        foreach (var key in oldLines.Routing.Keys.Union(newLines.Routing.Keys, StringComparer.Ordinal))
        {
            var oldLine = oldLines.Routing.GetValueOrDefault(key);
            var newLine = newLines.Routing.GetValueOrDefault(key);
            if (oldLine is null) structural += newLine!.Labor + newLine.Machine;
            else if (newLine is null) structural -= oldLine.Labor + oldLine.Machine;
            else
            {
                labor += newLine.Labor - oldLine.Labor;
                machine += newLine.Machine - oldLine.Machine;
            }
        }

        warehouse = ComparePillar(oldLines.Warehouse, newLines.Warehouse);
        logistics = ComparePillar(oldLines.Logistics, newLines.Logistics);
        var delta = newLines.Total - oldLines.Total;
        var residual = delta - price - usage - labor - machine - warehouse - logistics - structural;
        return new CostResult
        {
            OldStandardCost = Round(oldLines.Total), NewStandardCost = Round(newLines.Total), CostDelta = Round(delta),
            CostDeltaPct = oldLines.Total == 0 ? null : Round(delta / oldLines.Total * 100),
            PriceVariance = Round(price), UsageScrapVariance = Round(usage), LaborVariance = Round(labor),
            MachineVariance = Round(machine), WarehouseVariance = Round(warehouse),
            LogisticsVariance = Round(logistics),
            StructuralVariance = Round(structural), ReconciliationResidual = Round(residual)
        };
    }

    public static decimal Total(BomNode root) => Round(Calculate(root).Total);

    private static Breakdown Calculate(BomNode root)
    {
        var result = new Breakdown();
        var stack = new Stack<(BomNode Node, decimal Quantity, string Path, int Depth)>();
        stack.Push((root, 1m, PartSegment(root.PartId), 0));
        var seen = new HashSet<BomNode>();
        while (stack.TryPop(out var item))
        {
            if (item.Depth > 100 || !seen.Add(item.Node)) continue;
            var node = item.Node;
            var qty = item.Quantity;
            if (string.Equals(node.Type, "BUY", StringComparison.Ordinal))
                result.Materials[item.Path] = new MaterialLine(qty, node.UnitPrice ?? 0m);
            else
            {
                foreach (var route in node.RoutingSteps ?? [])
                {
                    var lot = Math.Max(1, node.StandardLotSize ?? 1);
                    var laborHeadcount = route.LaborHeadcount ?? 1m;
                    var overhead = route.LaborOverheadPct ?? 0m;
                    var labor = qty * (((route.SetupTimeMin ?? 0m) / lot + (route.RunTimeMin ?? 0m)) / 60m) *
                                (route.LaborRatePerHr ?? 0m) * laborHeadcount * (1m + overhead);
                    var machine = qty * (route.MachineTimeMin ?? 0m) / 60m * (route.MachineRatePerHr ?? 0m);
                    result.Routing[$"{item.Path}|R:{route.OpSeq ?? 0}"] = new RoutingLine(labor, machine);
                }
            }

            if (node.Warehouse is { } wh)
                result.Warehouse[item.Path] = qty * ((wh.HandlingCostPerUnit ?? 0m) + (wh.PackagingCostPerUnit ?? 0m) +
                                                     (wh.StorageDays ?? 0m) / 30m * (wh.StorageRatePerUnitMonth ?? 0m));
            if (node.Logistics is { } lg)
            {
                var shipmentLot = Math.Max(1m, lg.ShipmentLotSize ?? node.StandardLotSize ?? 1m);
                result.Logistics[item.Path] = qty * ((lg.FreightCostPerShipment ?? 0m) / shipmentLot +
                                                     (node.Type == "BUY"
                                                         ? (node.UnitPrice ?? 0m) * (lg.CustomsDutyPct ?? 0m)
                                                         : 0m) + (lg.InsuranceCostPerUnit ?? 0m));
            }

            foreach (var child in node.Children ?? [])
            {
                var childPath = $"{item.Path}/{PartSegment(child.PartId)}";
                stack.Push((child, qty * (child.QtyPer ?? 0m) * (1m + (child.ScrapRate ?? 0m)), childPath,
                    item.Depth + 1));
            }
        }

        return result;
    }

    private static decimal ComparePillar(Dictionary<string, decimal> oldLines, Dictionary<string, decimal> newLines)
    {
        var result = 0m;
        foreach (var key in oldLines.Keys.Union(newLines.Keys, StringComparer.Ordinal))
            result += newLines.GetValueOrDefault(key) - oldLines.GetValueOrDefault(key);
        return result;
    }

    private static string PartSegment(string? id)
    {
        var value = id ?? string.Empty;
        return $"{value.Length}:{value}";
    }

    private static decimal Round(decimal value) => decimal.Round(value, 2, MidpointRounding.AwayFromZero);
}