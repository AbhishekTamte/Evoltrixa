
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import {
  Logo,
  Skeleton,
  PageSkeleton,
  Card,
  Empty,
} from "../components/common";

describe("Logo", () => {
  it("renders Evoltrixa branding", () => {
    render(
      <MemoryRouter>
        <Logo />
      </MemoryRouter>
    );

    expect(
      screen.getByText("Evoltrixa")
    ).toBeInTheDocument();
  });

  it("links to the home page", () => {
    render(
      <MemoryRouter>
        <Logo />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("link", { name: "Evoltrixa" })
    ).toHaveAttribute("href", "/");
  });
});

describe("Skeleton", () => {
  it("renders the skeleton class", () => {
    const { container } = render(<Skeleton />);

    expect(container.firstElementChild)
      .toHaveClass("skeleton");
  });

  it("supports custom styling", () => {
    const { container } = render(
      <Skeleton className="h-24" />
    );

    expect(container.firstElementChild)
      .toHaveClass("skeleton", "h-24");
  });

  it("hides decorative loading elements from screen readers", () => {
    const { container } = render(<Skeleton />);

    expect(container.firstElementChild)
      .toHaveAttribute("aria-hidden", "true");
  });
});

describe("PageSkeleton", () => {
  it("provides an accessible loading status", () => {
    render(<PageSkeleton />);

    expect(
      screen.getByRole("status", { name: "Loading" })
    ).toBeInTheDocument();
  });

  it("renders all seven loading placeholders", () => {
    const { container } = render(<PageSkeleton />);

    expect(
      container.querySelectorAll(".skeleton")
    ).toHaveLength(7);
  });
});

describe("Card", () => {
  it("renders its title", () => {
    render(
      <Card title="Career Readiness">
        <p>Content</p>
      </Card>
    );

    expect(
      screen.getByRole("heading", {
        name: "Career Readiness",
      })
    ).toBeInTheDocument();
  });

  it("renders nested content", () => {
    render(
      <Card title="Profile">
        <button>Edit profile</button>
      </Card>
    );

    expect(
      screen.getByRole("button", {
        name: "Edit profile",
      })
    ).toBeInTheDocument();
  });

  it("preserves custom styling", () => {
    const { container } = render(
      <Card title="Dashboard" className="custom-card">
        Content
      </Card>
    );

    expect(container.firstElementChild)
      .toHaveClass("card", "custom-card");
  });
});

describe("Empty", () => {
  it("renders an empty-state message", () => {
    render(
      <Empty text="No recommendations available" />
    );

    expect(
      screen.getByText("No recommendations available")
    ).toBeInTheDocument();
  });
});
