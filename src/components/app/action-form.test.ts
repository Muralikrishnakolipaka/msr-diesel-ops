import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionForm } from "./action-form";

describe("ActionForm", () => {
  it("renders a server action form without using GET", () => {
    const html = renderToStaticMarkup(
      createElement(ActionForm, {
        action: async () => ({}),
        submit: "Sign in",
      })
    );

    expect(html).toContain("<form");
    expect(html).toContain('type="submit"');
    expect(html).not.toContain('method="get"');
  });
});
