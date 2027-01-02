import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Permission } from "@/features/identity/domain/permissions";

const { currentUser, query, database } = vi.hoisted(() => {
  const query = vi.fn();
  return { currentUser: vi.fn(), query, database: { dailyReport: { findMany: query } } };
});
vi.mock("@/app/session", () => ({ currentUser }));
vi.mock("@/infrastructure/db", () => ({ db: () => database }));
import { GET } from "./route";

const reviewer = (permissions: Permission[] = ["report.view", "report.verify"], sites: number[] | "all" = [7]) => ({
  twoStepEnabled: true, twoStepDueAt: null, mustChangePassword: false,
  scope: { userId: "reviewer", userName: "Office", permissions: new Set(permissions), sites },
});
const record = {id:1, siteId:7, site:{name:"Araku"}, reportDate:new Date("2026-12-29"), submittedBy:"Murali", submittedAt:new Date("2026-12-30T10:00:00Z"), used:75};

describe("DPR notifications endpoint", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    currentUser.mockResolvedValue(reviewer());
    query.mockResolvedValue([record]);
  });
  it("requires a signed-in reviewer with both permissions and completed account gates", async () => {
    currentUser.mockResolvedValueOnce(null);
    expect((await GET()).status).toBe(401);
    for (const user of [reviewer(["report.view"]), reviewer(["report.verify"]), {...reviewer(),mustChangePassword:true}]) {
      currentUser.mockResolvedValueOnce(user);
      expect((await GET()).status).toBe(403);
    }
    expect(query).not.toHaveBeenCalled();
  });
  it("does not require optional two-step setup, even after a legacy deadline", async () => {
    currentUser.mockResolvedValue({...reviewer(), twoStepEnabled: false, twoStepDueAt: new Date("2026-01-01")});
    expect((await GET()).status).toBe(200);
  });
  it("uses the real pending queue with site scope, no date filter or limit, and no private caching", async () => {
    const response = await GET();
    expect(currentUser).toHaveBeenCalledWith(false);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(query).toHaveBeenCalledWith(expect.objectContaining({where:{status:"submitted",deletedAt:null,site:{id:{in:[7]}}}}));
    expect(query.mock.calls[0][0]).not.toHaveProperty("take");
    expect(await response.json()).toEqual({pending:[{id:1,siteId:7,site:"Araku",date:"2026-12-29",submittedBy:"Murali",submittedAt:"2026-12-30T10:00:00.000Z"}]});
  });
  it("supports global reviewers and an empty queue after review", async () => {
    currentUser.mockResolvedValue(reviewer(["report.view","report.verify"],"all"));
    query.mockResolvedValue([]);
    expect(await (await GET()).json()).toEqual({pending:[]});
    expect(query).toHaveBeenCalledWith(expect.objectContaining({where:{status:"submitted",deletedAt:null,site:{}}}));
  });
});
