/** @jest-environment node */

const mockVerifySession = jest.fn();
const mockGetCollectionFormById = jest.fn();
const mockInsertValues = jest.fn();
const mockWriteOperationAudit = jest.fn();
const mockRevalidatePath = jest.fn();

jest.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));
jest.mock("@/lib/dal", () => ({
  verifySession: () => mockVerifySession(),
}));
jest.mock("@/lib/collection", () => ({
  getCollectionFormById: (...args: unknown[]) =>
    mockGetCollectionFormById(...args),
  getPassedFlowIds: jest.fn(),
}));
jest.mock("@/lib/operation-audit", () => ({
  writeOperationAudit: (...args: unknown[]) => mockWriteOperationAudit(...args),
}));
jest.mock("@/db/drizzle", () => ({
  db: {
    insert: () => ({
      values: (values: unknown) => {
        mockInsertValues(values);
        return {
          returning: async () => [{ id: 99 }],
        };
      },
    }),
  },
}));

import { duplicateCollectionForm } from "./collection";

const baseForm = {
  id: 10,
  title: "社团成员信息收集表",
  kind: "member",
  templateName: "社团成员信息收集表",
  instructions: "说明",
  extraFields: [],
  shareToken: "old-token",
  allowedRoles: [1, 2, 3, 4],
  allowedFlowIds: [5],
  status: "closed",
  createdBy: 1,
};

beforeEach(() => {
  mockVerifySession.mockReset();
  mockVerifySession.mockResolvedValue({ uid: 1, role: 3, realRole: 3 });
  mockGetCollectionFormById.mockReset();
  mockInsertValues.mockReset();
  mockWriteOperationAudit.mockReset();
  mockRevalidatePath.mockReset();
});

describe("duplicateCollectionForm", () => {
  it("clears expired startsAt and deadline when duplicating an ended form", async () => {
    mockGetCollectionFormById.mockResolvedValue({
      ...baseForm,
      startsAt: new Date("2020-01-01T00:00:00Z"),
      deadline: new Date("2020-02-01T00:00:00Z"),
    });

    const result = await duplicateCollectionForm(10);

    expect(result).toEqual({ success: true, data: { id: 99 } });
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "社团成员信息收集表（副本）",
        startsAt: null,
        deadline: null,
        status: "open",
        allowedRoles: [1, 2, 3, 4],
        allowedFlowIds: [5],
      }),
    );
  });

  it("keeps future startsAt and deadline when duplicating a form that has not passed deadline", async () => {
    const startsAt = new Date(Date.now() - 60_000);
    const deadline = new Date(Date.now() + 86_400_000);
    mockGetCollectionFormById.mockResolvedValue({
      ...baseForm,
      startsAt,
      deadline,
    });

    const result = await duplicateCollectionForm(10);

    expect(result).toEqual({ success: true, data: { id: 99 } });
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAt,
        deadline,
      }),
    );
  });
});
