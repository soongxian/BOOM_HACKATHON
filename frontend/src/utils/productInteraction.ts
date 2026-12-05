import type { BomNode, RoutingStep } from '../mock/data/everydayProducts'

export function flattenBom(node: BomNode): BomNode[] {
  return [node, ...node.children.flatMap(flattenBom)]
}

export function updatePart(root: BomNode, id: string, update: (node: BomNode) => BomNode): BomNode {
  if (root.part_id === id) return update(root)
  const children = root.children.map((child) => updatePart(child, id, update))
  return children.some((child, index) => child !== root.children[index]) ? { ...root, children } : root
}

export function updateOperation(root: BomNode, id: string, operation: number, change: Partial<RoutingStep>): BomNode {
  return updatePart(root, id, (node) => {
    if (!node.routing_steps.some((step) => step.operation === operation)) return node
    return {
      ...node,
      routing_steps: node.routing_steps.map((step) =>
        step.operation === operation ? { ...step, ...change } : step),
    }
  })
}

export function parseNonnegative(text: string): number | undefined {
  if (text.trim() === '') return undefined
  const value = Number(text)
  return Number.isFinite(value) && value >= 0 ? value : undefined
}
