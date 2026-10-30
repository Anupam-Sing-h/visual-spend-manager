import type { CategoryNode, SystemCategoryKey } from "@/types/models";
import type { IExpenseRepository } from "./IExpenseRepository";

export const UNCATEGORIZED_SYSTEM_KEY: SystemCategoryKey = "uncategorized";
export const UNCATEGORIZED_NAME = "Uncategorized";

async function findSystemCategory(
  repo: IExpenseRepository
): Promise<CategoryNode | undefined> {
  const nodes = await repo.getAllCategoryNodes();
  return nodes.find((node) => node.systemKey === UNCATEGORIZED_SYSTEM_KEY);
}

export async function ensureSystemCategory(
  repo: IExpenseRepository
): Promise<CategoryNode> {
  const nodes = await repo.getAllCategoryNodes();
  const existing = nodes.find(
    (node) => node.systemKey === UNCATEGORIZED_SYSTEM_KEY
  );
  if (existing) return existing;

  const nextOrderIndex =
    nodes
      .filter((node) => node.parentId === null)
      .reduce((max, node) => Math.max(max, node.orderIndex), -1) + 1;

  const input = {
    name: UNCATEGORIZED_NAME,
    icon: "tag",
    colorHex: "#8E8E93",
    parentId: null,
    orderIndex: nextOrderIndex,
    systemKey: UNCATEGORIZED_SYSTEM_KEY,
  };

  for (let attempt = 0; ; attempt += 1) {
    let name = UNCATEGORIZED_NAME;
    if (attempt > 0) {
      name = attempt === 1
        ? `${UNCATEGORIZED_NAME} (system)`
        : `${UNCATEGORIZED_NAME} (system ${attempt})`;
    }
    try {
      return await repo.addCategoryNode({
        ...input,
        name,
        orderIndex: nextOrderIndex + attempt,
      });
    } catch (error) {
      const raced = await findSystemCategory(repo);
      if (raced) return raced;
      if (!(error instanceof Error) || error.name !== "DuplicateCategoryError") {
        throw error;
      }
    }
  }
}
