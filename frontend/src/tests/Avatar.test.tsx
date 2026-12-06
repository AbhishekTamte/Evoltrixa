
import { describe, expect, it, vi } from "vitest";
import {
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import { Avatar } from "../components/common/Avatar";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

function renderAvatar(name: string, className?: string) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <Avatar name={name} className={className} />
    </QueryClientProvider>
  );
}

function noPicture() {
  vi.mocked(api.get).mockResolvedValue({
    status: 204,
    data: null,
  });
}

describe("Avatar", () => {
  it("renders the first initial when no picture exists", async () => {
    noPicture();

    renderAvatar("Test Student");

    expect(screen.getByText("T"))
      .toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/profile/picture",
        { responseType: "blob" }
      );
    });
  });

  it("converts lowercase initials to uppercase", () => {
    noPicture();

    renderAvatar("student");

    expect(screen.getByText("S"))
      .toBeInTheDocument();
  });

  it("ignores leading whitespace", () => {
    noPicture();

    renderAvatar("   Test Student");

    expect(screen.getByText("T"))
      .toBeInTheDocument();
  });

  it("renders a fallback for an empty name", () => {
    noPicture();

    renderAvatar("");

    expect(screen.getByText("?"))
      .toBeInTheDocument();
  });

  it("renders a fallback for whitespace-only names", () => {
    noPicture();

    renderAvatar("    ");

    expect(screen.getByText("?"))
      .toBeInTheDocument();
  });

  it("accepts a custom avatar size", () => {
    noPicture();

    renderAvatar("Test Student", "h-16 w-16");

    expect(screen.getByText("T"))
      .toHaveClass("h-16", "w-16");
  });

  it("uses the default avatar size", () => {
    noPicture();

    renderAvatar("Test Student");

    expect(screen.getByText("T"))
      .toHaveClass("h-9", "w-9");
  });

  it("renders the uploaded profile picture", async () => {
    const blob = new Blob(
      ["test-image"],
      { type: "image/png" }
    );

    vi.mocked(api.get).mockResolvedValue({
      status: 200,
      data: blob,
    });

    renderAvatar("Test Student");

    const picture = await screen.findByAltText("");

    expect(picture).toBeInTheDocument();

    expect(picture.getAttribute("src"))
      .toMatch(/^data:image\/png;base64,/);

    expect(screen.queryByText("T"))
      .not.toBeInTheDocument();
  });

  it("retains the fallback when the picture request fails", async () => {
    vi.mocked(api.get).mockRejectedValue(
      new Error("Network unavailable")
    );

    renderAvatar("Test Student");

    await waitFor(() => {
      expect(api.get).toHaveBeenCalled();
    });

    expect(screen.getByText("T"))
      .toBeInTheDocument();
  });
});
