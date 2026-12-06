
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import {
  MemoryRouter,
  useLocation,
} from "react-router-dom";

import {
  LayoutDashboard,
  Briefcase,
  Map,
} from "lucide-react";

import {
  Sidebar,
  type NavItem,
} from "../components/layout/Sidebar";

// Avatar has its own independent tests.
vi.mock("../components/common/Avatar", () => ({
  Avatar: ({ name }: { name: string }) => (
    <span>{name.trim()[0]}</span>
  ),
}));

const items: NavItem[] = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    to: "/dashboard",
  },
  {
    label: "Career Discovery",
    icon: Briefcase,
    to: "/careers",
  },
  {
    label: "Adaptive Roadmap",
    icon: Map,
    tag: "Coming Soon",
  },
];

function CurrentLocation() {
  const location = useLocation();

  return (
    <output data-testid="current-location">
      {location.pathname}
    </output>
  );
}

function renderSidebar(collapsed = false) {
  const onToggle = vi.fn();
  const onNavigate = vi.fn();
  const onLogout = vi.fn();

  const result = render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Sidebar
        items={items}
        collapsed={collapsed}
        userName="Test Student"
        email="student@example.com"
        onToggle={onToggle}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <CurrentLocation />
    </MemoryRouter>
  );

  return {
    ...result,
    onToggle,
    onNavigate,
    onLogout,
  };
}

describe("Sidebar", () => {
  it("renders Evoltrixa branding", () => {
    renderSidebar();

    expect(
      screen.getByText("Evoltrixa")
    ).toBeInTheDocument();
  });

  it("displays active navigation modules", () => {
    renderSidebar();

    expect(
      screen.getByRole("link", {
        name: "Dashboard",
      })
    ).toHaveAttribute("href", "/dashboard");

    expect(
      screen.getByRole("link", {
        name: "Career Discovery",
      })
    ).toHaveAttribute("href", "/careers");
  });

  it("marks the current route as active", () => {
    renderSidebar();

    expect(
      screen.getByRole("link", {
        name: "Dashboard",
      })
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks upcoming modules as disabled", () => {
    renderSidebar();

    const upcoming = screen.getByRole("link", {
      name: /Adaptive Roadmap, Coming Soon/i,
    });

    expect(upcoming)
      .toHaveAttribute("aria-disabled", "true");

    expect(upcoming)
      .not.toHaveAttribute("href");
  });

  it("displays the Soon badge", () => {
    renderSidebar();

    expect(screen.getByText("Soon"))
      .toBeInTheDocument();
  });

  it("navigates to an active module", async () => {
    const user = userEvent.setup();
    const { onNavigate } = renderSidebar();

    await user.click(
      screen.getByRole("link", {
        name: "Career Discovery",
      })
    );

    expect(
      screen.getByTestId("current-location")
    ).toHaveTextContent("/careers");

    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("does not navigate to an inactive module", async () => {
    const user = userEvent.setup();
    const { onNavigate } = renderSidebar();

    await user.click(
      screen.getByRole("link", {
        name: /Adaptive Roadmap, Coming Soon/i,
      })
    );

    expect(
      screen.getByTestId("current-location")
    ).toHaveTextContent("/dashboard");

    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("calls the sidebar collapse handler", async () => {
    const user = userEvent.setup();
    const { onToggle } = renderSidebar();

    await user.click(
      screen.getByRole("button", {
        name: "Collapse sidebar",
      })
    );

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("calls the sidebar expand handler", async () => {
    const user = userEvent.setup();
    const { onToggle } = renderSidebar(true);

    await user.click(
      screen.getByRole("button", {
        name: "Expand sidebar",
      })
    );

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("hides navigation text in collapsed mode", () => {
    renderSidebar(true);

    expect(
      screen.queryByText("Career Discovery")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Career Discovery",
      })
    ).toBeInTheDocument();
  });

  it("provides tooltips in collapsed mode", () => {
    renderSidebar(true);

    const link = screen.getByRole("link", {
      name: "Career Discovery",
    });

    fireEvent.mouseEnter(link);

    expect(
      screen.getByRole("tooltip")
    ).toHaveTextContent("Career Discovery");

    fireEvent.mouseLeave(link);

    expect(
      screen.queryByRole("tooltip")
    ).not.toBeInTheDocument();
  });

  it("displays the signed-in user's name", () => {
    renderSidebar();

    expect(screen.getByText("Test Student"))
      .toBeInTheDocument();
  });

  it("opens the account menu", async () => {
    const user = userEvent.setup();

    renderSidebar();

    const account = screen.getByRole("button", {
      name: "Account menu",
    });

    expect(account)
      .toHaveAttribute("aria-expanded", "false");

    await user.click(account);

    expect(account)
      .toHaveAttribute("aria-expanded", "true");

    expect(screen.getByRole("menu"))
      .toBeInTheDocument();

    expect(screen.getByText("student@example.com"))
      .toBeInTheDocument();
  });

  it("closes the account menu", async () => {
    const user = userEvent.setup();

    renderSidebar();

    await user.click(
      screen.getByRole("button", {
        name: "Account menu",
      })
    );

    await user.click(
      screen.getByRole("button", {
        name: "Close account menu",
      })
    );

    expect(screen.queryByRole("menu"))
      .not.toBeInTheDocument();
  });

  it("navigates to account settings", async () => {
    const user = userEvent.setup();
    const { onNavigate } = renderSidebar();

    await user.click(
      screen.getByRole("button", {
        name: "Account menu",
      })
    );

    await user.click(
      screen.getByRole("menuitem", {
        name: "Account settings",
      })
    );

    expect(
      screen.getByTestId("current-location")
    ).toHaveTextContent("/settings");

    expect(onNavigate).toHaveBeenCalledTimes(1);

    expect(screen.queryByRole("menu"))
      .not.toBeInTheDocument();
  });

  it("calls the logout handler", async () => {
    const user = userEvent.setup();
    const { onLogout } = renderSidebar();

    await user.click(
      screen.getByRole("button", {
        name: "Account menu",
      })
    );

    await user.click(
      screen.getByRole("menuitem", {
        name: "Log out",
      })
    );

    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
