import { render, screen } from "@testing-library/react";
import { Logo } from "./Logo";

describe("Logo", () => {
  it("has the accessible name CareVoice", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: "CareVoice" })).toBeInTheDocument();
  });

  it("keeps the name when shown without the wordmark", () => {
    render(<Logo wordmark={false} />);
    expect(screen.getByRole("img", { name: "CareVoice" })).toBeInTheDocument();
  });
});
