import type { ReactElement } from "react";
import type { OriginalBom, PartRow } from "../../configureSupport";


export function BomBreakdown({ product, parts, selected, onSelect, disabled }: { product: OriginalBom; parts: PartRow[]; selected: number; onSelect: (index: number) => void; disabled: boolean }) {
  const indices = new Map(parts.map(({ path }, i) => [path.join("."), i]));
  function branch(node: OriginalBom, path: number[], total: number): ReactElement {
    const key = path.join(".");
    const index = indices.get(key);
    const quantity = node.qty_per ?? 1;
    const extended = total * quantity;
    return (
      <li key={key}>
        {index === undefined ? (
          <>
            <strong>{node.part_name}</strong>
            <span className="bom-quantity">× {quantity}</span>
            <ul>{(node.children ?? []).map((child, i) =>
              branch(child, [...path, i], extended),
            )}</ul>
          </>
        ) : (
          <button type="button" disabled={disabled} aria-pressed={selected === index}
            onClick={() => onSelect(index)}>
            {node.part_name}
            <span>× {quantity}{extended !== quantity && ` · ${extended} per finished product`}</span>
          </button>
        )}
      </li>
    );
  }
  return (
    <section className="bom-breakdown" aria-label="Bill of materials">
      <h3>Bill of materials</h3>
      <p>Quantities are per parent assembly. Select a purchased part to edit it.</p>
      <strong>{product.part_name}</strong>
      <ul>{product.children.map((child, i) => branch(child, [i], 1))}</ul>
    </section>
  );
}

