import { describe,it,expect,vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "@/features/identity/domain/access";
import { indentSuggestions } from "./records";

const actor:AccessScope={userId:"u",userName:"User",permissions:new Set(["indent.view"]),sites:"all"};
describe("live indent history query",()=>{
  it("queries only exact normalized confirmed purchases for the selected site and paginates",async()=>{
    const groupBy=vi.fn().mockResolvedValue([{_min:{description:"Hydraulic Oil"}}]);
    const findMany=vi.fn().mockResolvedValue([]);
    const count=vi.fn().mockResolvedValue(42);
    const db={indentItem:{groupBy,findMany,count}} as unknown as PrismaClient;
    const result=await indentSuggestions(db,actor,7," HYDRAULIC  OIL ",2);
    const where={deletedAt:null,siteId:7,descriptionKey:"hydraulic oil",purchaseDate:{not:null}};
    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({where:{deletedAt:null,siteId:7,descriptionKey:{contains:"hydraulic oil"}}}));
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where,skip:25,take:25,orderBy:[{purchaseDate:"desc"},{id:"desc"}]}));
    expect(count).toHaveBeenCalledWith({where});
    expect(result).toMatchObject({items:["Hydraulic Oil"],count:42,page:2,pageSize:25});
  });
  it("rejects a site outside the user's permission before accessing the database",async()=>{
    const db={} as PrismaClient;
    await expect(indentSuggestions(db,{...actor,sites:[7]},8,"Hydraulic Oil")).rejects.toThrow("Site outside");
  });
});
