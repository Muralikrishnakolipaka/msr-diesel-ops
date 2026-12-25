import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionForm } from "./action-form";

describe("ActionForm", () => {
  // Pressed before the scripts load, a form without this puts passwords in the web address.
  it("posts, so what was typed never goes into the address", () => {
    const html = renderToStaticMarkup(createElement(ActionForm, { action: async () => ({}), submit: "Sign in" }));
    expect(html).toContain('method="post"');
  });
});
