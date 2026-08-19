import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Money } from "./Format";
import { StatusBadge } from "./StatusBadge";

describe("shared presentation", () => {
  it("formats India-first currency without changing the decimal input", () => {
    render(<p><Money amount="1234.50" /></p>);
    expect(screen.getByText(/1,234\.50/)).toBeInTheDocument();
  });

  it("renders a textual status in addition to color", () => {
    render(<StatusBadge value="REAUTH_REQUIRED" />);
    expect(screen.getByText("reauth required")).toBeVisible();
  });
});
