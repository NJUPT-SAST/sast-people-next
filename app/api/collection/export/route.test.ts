/** @jest-environment node */

const mockVerifySession = jest.fn();
const mockGetCollectionFormById = jest.fn();
const mockListCollectionSubmissions = jest.fn();
const mockListPeopleUsersByLinkIds = jest.fn();
const mockWriteOperationAudit = jest.fn();
const mockLogServerError = jest.fn();

jest.mock("@/lib/dal", () => ({
  verifySession: () => mockVerifySession(),
}));
jest.mock("@/lib/collection", () => ({
  getCollectionFormById: (...args: unknown[]) =>
    mockGetCollectionFormById(...args),
  listCollectionSubmissions: (...args: unknown[]) =>
    mockListCollectionSubmissions(...args),
}));
jest.mock("@/lib/link/user-lookup", () => ({
  listPeopleUsersByLinkIds: (...args: unknown[]) =>
    mockListPeopleUsersByLinkIds(...args),
}));
jest.mock("@/lib/operation-audit", () => ({
  writeOperationAudit: (...args: unknown[]) => mockWriteOperationAudit(...args),
}));
jest.mock("@/lib/server-error-log", () => {
  const actual = jest.requireActual("@/lib/server-error-log");
  return {
    ...actual,
    logServerError: (...args: unknown[]) => mockLogServerError(...args),
  };
});

import { NextRequest } from "next/server";
import { GET } from "./route";

const formFixture = {
  id: 12,
  title: "社团成员信息收集表",
  extraFields: [
    { id: "name", label: "姓名", type: "text", required: true, options: [] },
    { id: "birthMonth", label: "出生年月", type: "month", required: true, options: [] },
  ],
};

const submissionFixture = {
  id: 101,
  fkFormId: 12,
  fkUserId: 42,
  department: "software",
  extraAnswers: { name: "张三", birthMonth: "2005-03" },
  returnNote: null,
  createdAt: new Date("2026-10-01T00:00:00Z"),
  updatedAt: new Date("2026-10-01T01:00:00Z"),
};

beforeEach(() => {
  mockVerifySession.mockReset();
  mockVerifySession.mockResolvedValue({ uid: 1, role: 3, realRole: 3 });
  mockGetCollectionFormById.mockReset();
  mockGetCollectionFormById.mockResolvedValue(formFixture);
  mockListCollectionSubmissions.mockReset();
  mockListCollectionSubmissions.mockResolvedValue([submissionFixture]);
  mockListPeopleUsersByLinkIds.mockReset();
  mockWriteOperationAudit.mockReset();
  mockLogServerError.mockReset();
});

const readCsvLines = async (res: Response) => {
  const bytes = new Uint8Array(await res.arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  return new TextDecoder("utf-8", { ignoreBOM: true })
    .decode(bytes)
    .trimEnd()
    .split("\n");
};

describe("GET /api/collection/export", () => {
  it("exports submissions without querying Link when name field exists and includePhone is omitted", async () => {
    const req = new NextRequest("https://people.example/api/collection/export?formId=12");
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockListPeopleUsersByLinkIds).not.toHaveBeenCalled();

    const lines = await readCsvLines(res);
    expect(lines[0]).toBe("\uFEFF姓名,出生年月,填写人部门,退回说明,提交时间,最后更新");
    expect(lines[1]).toContain('张三,"=""2005-03""",软件研发部');
  });

  it("attaches Link phone with sensitive visibility when includePhone=1", async () => {
    mockListPeopleUsersByLinkIds.mockResolvedValue(
      new Map([[42, { name: "张三", phone: "13800138042" }]]),
    );

    const req = new NextRequest(
      "https://people.example/api/collection/export?formId=12&includePhone=1",
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(mockListPeopleUsersByLinkIds).toHaveBeenCalledWith([42], {
      canViewSensitiveInfo: true,
    });
    expect(mockWriteOperationAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "collection.submissions.export",
        metadata: { count: 1, includePhone: true },
      }),
    );

    const lines = await readCsvLines(res);
    expect(lines[0]).toBe(
      "\uFEFF姓名,出生年月,Link 手机号,填写人部门,退回说明,提交时间,最后更新",
    );
    expect(lines[1]).toContain('张三,"=""2005-03""",13800138042,软件研发部');
  });

  it("returns 500 if Link lookup fails when includePhone=1 is explicitly requested", async () => {
    mockListPeopleUsersByLinkIds.mockRejectedValue(new Error("Link unavailable"));

    const req = new NextRequest(
      "https://people.example/api/collection/export?formId=12&includePhone=1",
    );
    const res = await GET(req);

    expect(res.status).toBe(500);
    expect(mockLogServerError).toHaveBeenCalled();
  });

  it("rejects users below manager role", async () => {
    mockVerifySession.mockResolvedValue({ uid: 2, role: 1, realRole: 1 });

    const req = new NextRequest(
      "https://people.example/api/collection/export?formId=12&includePhone=1",
    );
    const res = await GET(req);

    expect(res.status).toBe(403);
    expect(mockListPeopleUsersByLinkIds).not.toHaveBeenCalled();
  });
});
