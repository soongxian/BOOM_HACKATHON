namespace BOOM_PIPELINE.UseCase;

public static class HardGuard
{
    private static readonly HashSet<string> Units = new(StringComparer.OrdinalIgnoreCase)
        { "PCS", "KG", "G", "M", "MM", "L", "SET" };

    private static readonly HashSet<string> StorageTypes = new(StringComparer.OrdinalIgnoreCase)
        { "STANDARD", "ESD_CONTROLLED", "CLIMATE_CONTROLLED", "HEAVY_RACK" };

    private static readonly HashSet<string> FreightModes = new(StringComparer.OrdinalIgnoreCase)
        { "SEA", "TRUCK", "AIR", "EXPRESS" };

    public static List<GuardFinding> CheckSingle(BomNode? node, string root = "baseline")
    {
        var findings = new List<GuardFinding>();
        ValidateTree(node, root, null, new HashSet<string>(StringComparer.Ordinal), findings, 0,
            new HashSet<BomNode>());
        return findings;
    }

    public static List<GuardFinding> Check(BomNode? baseline, BomNode? proposed)
    {
        var findings = new List<GuardFinding>();
        ValidateTree(baseline, "baseline", null, new HashSet<string>(StringComparer.Ordinal), findings, 0,
            new HashSet<BomNode>());
        ValidateTree(proposed, "proposed", baseline, new HashSet<string>(StringComparer.Ordinal), findings, 0,
            new HashSet<BomNode>());
        if (baseline is not null && proposed is not null && !string.IsNullOrEmpty(baseline.PartId) &&
            !string.IsNullOrEmpty(proposed.PartId) &&
            !string.Equals(baseline.PartId, proposed.PartId, StringComparison.Ordinal))
        {
            Add(findings, "R1", "proposed.part_id", "The baseline and proposed root part IDs must match.",
                proposed.PartId, baseline.PartId, proposed.PartId);
        }

        return findings;
    }

    private static void ValidateTree(BomNode? node, string path, BomNode? baseline, HashSet<string> ancestors,
        List<GuardFinding> findings, int depth, HashSet<BomNode> seen)
    {
        if (node is null)
        {
            Add(findings, "R1", path, "A BOM node is required.");
            return;
        }

        if (depth > 100 || !seen.Add(node))
        {
            Add(findings, "R5", path, "BOM nesting is cyclic or exceeds the supported depth.");
            return;
        }

        var id = string.IsNullOrWhiteSpace(node.PartId)
            ? (depth == 0 ? "ROOT" : "CHILD_OF_" + string.Join("/", ancestors))
            : node.PartId.Trim();
        CheckRequired(node.PartId, "part_id", "A part ID is required.", baseline?.PartId ?? "PART-NEW");
        CheckRequired(node.Revision, "revision", "A revision is required.",
            !string.IsNullOrWhiteSpace(baseline?.Revision) ? baseline!.Revision : "Rev A");
        CheckRequired(node.Uom, "uom", "A unit of measure is required.",
            Units.Contains(baseline?.Uom ?? "") ? baseline?.Uom ?? "PCS" : "PCS");
        if (node.Type is not ("MAKE" or "BUY"))
            Add(findings, "R1", path + ".type", "Type must be MAKE or BUY.", node.Type,
                baseline?.Type is "MAKE" or "BUY" ? baseline.Type : (node.Children?.Count > 0 ? "MAKE" : "BUY"), id);
        if (node.QtyPer is null)
            Add(findings, "R1", path + ".qty_per", "Quantity per is required.", null,
                baseline?.QtyPer > 0 ? baseline.QtyPer : 1m, id);
        if (node.QtyPer is <= 0)
            Add(findings, "R2", path + ".qty_per", "Quantity per must be greater than zero.", node.QtyPer,
                baseline?.QtyPer > 0 ? baseline.QtyPer : 1m, id);
        if (node.ScrapRate is null or < 0 or >= 0.5m)
            Add(findings, "R2", path + ".scrap_rate", "Scrap rate must be from zero up to, but not including, 0.5.",
                node.ScrapRate, baseline?.ScrapRate is >= 0 and < 0.5m ? baseline.ScrapRate : 0m, id);
        if (!string.IsNullOrWhiteSpace(node.Uom) && !Units.Contains(node.Uom.Trim()))
            Add(findings, "R3", path + ".uom", "Unit of measure is not supported.", node.Uom,
                Units.Contains(baseline?.Uom ?? "") ? baseline?.Uom ?? "PCS" : "PCS", id);

        var children = node.Children ?? [];
        var routes = node.RoutingSteps ?? [];
        if (node.Type == "BUY" && (children.Count != 0 || routes.Count != 0))
            Add(findings, "R1", path, "A BUY part cannot have child parts or routing steps.", null, null, id);
        if (node.Type == "MAKE")
        {
            if (children.Count == 0)
                Add(findings, "R4", path + ".children", "A MAKE part must contain at least one child.", null, null, id,
                    patch: new() { ["__restore_children"] = baseline?.Children });
            if (routes.Count == 0)
                Add(findings, "R4", path + ".routing_steps", "A MAKE part must contain at least one routing step.",
                    null, null, id, patch: new() { ["__restore_routing_steps"] = baseline?.RoutingSteps });
        }

        if (node.Type == "BUY" && (node.UnitPrice is null or < 0))
            Add(findings, "R2", path + ".unit_price", "BUY unit price must be present and nonnegative.", node.UnitPrice,
                baseline?.UnitPrice is >= 0 ? baseline.UnitPrice : 0m, id);
        if (node.Type == "MAKE" && (node.StandardLotSize is null or < 1))
            Add(findings, "R2", path + ".standard_lot_size", "MAKE standard lot size must be at least one.",
                node.StandardLotSize, baseline?.StandardLotSize >= 1 ? baseline.StandardLotSize : 100, id);

        if (!string.IsNullOrWhiteSpace(node.PartId) && !ancestors.Add(node.PartId))
        {
            Add(findings, "R5", path + ".part_id", "A part cannot appear again in its own ancestor chain.", node.PartId,
                null, id, patch: new() { ["__remove_cyclic_child"] = node.PartId });
            seen.Remove(node);
            return;
        }

        var childIds = new HashSet<string>(StringComparer.Ordinal);
        for (var index = 0; index < children.Count; index++)
        {
            var child = children[index];
            if (child is not null && !string.IsNullOrWhiteSpace(child.PartId) && !childIds.Add(child.PartId))
                Add(findings, "R6", $"{path}.children[{index}].part_id",
                    "Child part IDs must be unique under a parent.", child.PartId, null, id,
                    patch: new() { ["__dedupe_child"] = child.PartId });
        }

        var seqs = new HashSet<int>();
        var nextSeq = routes.Where(route => route is not null && route.OpSeq > 0).Select(route => route.OpSeq!.Value).DefaultIfEmpty(0)
            .Max();
        for (var index = 0; index < routes.Count; index++)
        {
            var route = routes[index];
            var routePath = $"{path}.routing_steps[{index}]";
            if (route is null)
            {
                Add(findings, "R1", routePath, "A routing step is required.", entity: id);
                continue;
            }
            if (route.OpSeq is null or <= 0)
            {
                nextSeq += 10;
                Add(findings, "R1", routePath + ".op_seq", "Operation sequence must be positive.", route.OpSeq, nextSeq,
                    id);
            }
            else if (!seqs.Add(route.OpSeq.Value))
            {
                nextSeq += 10;
                Add(findings, "R6", routePath + ".op_seq", "Operation sequences must be unique within a part.",
                    route.OpSeq, nextSeq, id);
            }

            if (string.IsNullOrWhiteSpace(route.OpName))
                Add(findings, "R1", routePath + ".op_name", "An operation name is required.", route.OpName,
                    "Assembly Operation", id);
            CheckNonnegative(route.SetupTimeMin, "setup_time_min", routePath, id, findings);
            CheckNonnegative(route.RunTimeMin, "run_time_min", routePath, id, findings);
            CheckNonnegative(route.MachineTimeMin, "machine_time_min", routePath, id, findings);
            CheckNonnegative(route.LaborRatePerHr, "labor_rate_per_hr", routePath, id, findings);
            CheckNonnegative(route.MachineRatePerHr, "machine_rate_per_hr", routePath, id, findings);
            if (route.LaborHeadcount < 0)
                Add(findings, "R2", routePath + ".labor_headcount", "Labor headcount cannot be negative.",
                    route.LaborHeadcount, 1, id);
            if (route.LaborOverheadPct < 0)
                Add(findings, "R2", routePath + ".labor_overhead_pct", "Labor overhead cannot be negative.",
                    route.LaborOverheadPct, 0, id);
        }

        if (node.Warehouse is { } warehouse)
        {
            if (!StorageTypes.Contains(warehouse.StorageType ?? ""))
                Add(findings, "R7", path + ".warehouse.storage_type", "Warehouse storage type is unsupported.",
                    warehouse.StorageType, "STANDARD", id);
            CheckNonnegative(warehouse.StorageDays, "storage_days", path + ".warehouse", id, findings, "R7");
            CheckNonnegative(warehouse.StorageRatePerUnitMonth, "storage_rate_per_unit_month", path + ".warehouse", id,
                findings, "R7");
            CheckNonnegative(warehouse.HandlingCostPerUnit, "handling_cost_per_unit", path + ".warehouse", id, findings,
                "R7");
            CheckNonnegative(warehouse.PackagingCostPerUnit, "packaging_cost_per_unit", path + ".warehouse", id,
                findings, "R7");
        }

        if (node.Logistics is { } logistics)
        {
            if (!FreightModes.Contains(logistics.FreightMode ?? ""))
                Add(findings, "R7", path + ".logistics.freight_mode", "Freight mode is unsupported.",
                    logistics.FreightMode, "SEA", id);
            CheckNonnegative(logistics.FreightCostPerShipment, "freight_cost_per_shipment", path + ".logistics", id,
                findings, "R7");
            CheckNonnegative(logistics.InsuranceCostPerUnit, "insurance_cost_per_unit", path + ".logistics", id,
                findings, "R7");
            if (logistics.ShipmentLotSize is null or < 1)
                Add(findings, "R7", path + ".logistics.shipment_lot_size", "Shipment lot size must be at least one.",
                    logistics.ShipmentLotSize, 50, id);
            if (logistics.CustomsDutyPct is null or < 0 or >= 1)
                Add(findings, "R7", path + ".logistics.customs_duty_pct",
                    "Customs duty must be from zero up to, but not including, one.", logistics.CustomsDutyPct, 0, id);
        }

        var childAncestors = new HashSet<string>(ancestors, StringComparer.Ordinal);
        for (var index = 0; index < children.Count; index++)
        {
            var child = children[index];
            var childBaseline = baseline?.Children?.FirstOrDefault(candidate =>
                candidate is not null && string.Equals(candidate.PartId, child?.PartId?.Trim(), StringComparison.Ordinal));
            ValidateTree(child, $"{path}.children[{index}]", childBaseline, childAncestors, findings, depth + 1, seen);
        }

        if (!string.IsNullOrWhiteSpace(node.PartId)) ancestors.Remove(node.PartId);
        seen.Remove(node);

        void CheckRequired(string? value, string field, string message, object suggested)
        {
            if (string.IsNullOrWhiteSpace(value))
                Add(findings, "R1", path + "." + field, message, value, suggested, id);
        }
    }

    private static void CheckNonnegative(decimal? value, string field, string basePath, string entityId,
        List<GuardFinding> findings, string rule = "R2")
    {
        if (value is null or < 0)
            Add(findings, rule, basePath + "." + field, $"{field} must be present and nonnegative.", value, 0m,
                entityId);
    }

    private static void Add(List<GuardFinding> findings, string rule, string field, string message,
        object? current = null,
        object? suggested = null, string? entity = null, string? fix = null,
        Dictionary<string, object?>? patch = null) =>
        findings.Add(new GuardFinding
        {
            RuleId = rule, Field = field, Message = message, CurrentValue = current, SuggestedValue = suggested,
            EntityId = entity, SuggestedFix = fix, Patch = patch
        });
}
