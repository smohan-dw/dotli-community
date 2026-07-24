import { beforeEach, describe, expect, it, vi } from "vitest";

const sharedAuth = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  listeners: new Set<
    (change: { siteId: string; key: string; value: string | null }) => void
  >(),
}));

vi.mock("@dotli/protocol/client", () => ({
  readSharedAuthStorage: async (siteId: string, key: string) => {
    return sharedAuth.storage.get(`${siteId}:${key}`) ?? null;
  },
  writeSharedAuthStorage: async (
    siteId: string,
    key: string,
    value: string,
  ) => {
    sharedAuth.storage.set(`${siteId}:${key}`, value);
  },
  clearSharedAuthStorage: async (siteId: string, key: string) => {
    sharedAuth.storage.delete(`${siteId}:${key}`);
  },
  subscribeSharedAuthStorage: (
    listener: (change: {
      siteId: string;
      key: string;
      value: string | null;
    }) => void,
  ) => {
    sharedAuth.listeners.add(listener);
    return () => {
      sharedAuth.listeners.delete(listener);
    };
  },
}));

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function installTopbarDom(): void {
  document.body.innerHTML = `
    <a id="topbar-home"></a>
    <button id="auth-button" disabled></button>
    <div id="auth-modal-backdrop">
      <div id="auth-modal-title"></div>
      <div id="auth-modal-qr"></div>
      <div id="auth-modal-reason"></div>
      <div id="auth-modal-hint"></div>
      <button id="auth-modal-close"></button>
    </div>
    <div id="user-popover">
      <span id="user-popover-username"></span>
      <button id="user-popover-disconnect"></button>
    </div>
    <button id="theme-toggle" aria-expanded="false"></button>
    <div id="theme-popover" role="menu">
      <button class="theme-popover-option" role="menuitemradio" aria-checked="false" data-theme-option="light" tabindex="-1"></button>
      <button class="theme-popover-option" role="menuitemradio" aria-checked="false" data-theme-option="dark" tabindex="-1"></button>
      <button class="theme-popover-option" role="menuitemradio" aria-checked="false" data-theme-option="system" tabindex="-1"></button>
    </div>
    <button id="mode-button"></button>
    <div id="mode-popover"><div id="mode-popover-content"></div></div>
    <div id="mode-popover-backdrop"></div>
    <button id="permissions-button"></button>
    <div id="permissions-popover"><div id="permissions-popover-list"></div></div>
    <div id="permissions-popover-backdrop"></div>
  `;
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sharedAuth.storage.clear();
  sharedAuth.listeners.clear();
  document.body.innerHTML = "";
});

describe("topbar disconnect", () => {
  it("As a dotli integrator, the host emits the Rust-core disconnect request", async () => {
    // Given
    const { requestTruapiDisconnect } = await import("@dotli/ui/topbar");
    let requests = 0;
    window.addEventListener(
      "dotli:truapi-disconnect-request",
      () => {
        requests += 1;
      },
      { once: true },
    );

    // When
    requestTruapiDisconnect();

    // Then
    expect(requests).toBe(1);
  }, 10_000);

  it("As a dotli integrator, the host routes the disconnect button through the Rust-core event path", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    let requests = 0;
    window.addEventListener("dotli:truapi-disconnect-request", () => {
      requests += 1;
    });

    initTopBar();
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: { tag: "Connected", session: { connected: true } },
      }),
    );

    // When
    document.getElementById("auth-button")?.click();

    // Then
    expect(
      document.getElementById("user-popover")?.classList.contains("open"),
    ).toBe(true);

    // When
    document.getElementById("user-popover-disconnect")?.click();

    // Then
    expect(requests).toBe(1);
    expect(
      document.getElementById("user-popover")?.classList.contains("open"),
    ).toBe(false);
  });

  it("As a dotli integrator, the host renders the connected username from the Rust-core auth state", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Connected",
          session: {
            connected: true,
            publicKey:
              "0x000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
            liteUsername: "pgherveou.04",
            primaryUsername: "pgherveou.04",
          },
        },
      }),
    );

    // Then
    expect(document.getElementById("auth-button")?.textContent).toBe("PG");
    expect(document.getElementById("user-popover-username")?.textContent).toBe(
      "pgherveou.04",
    );
  });
});

describe("topbar login cancellation", () => {
  it("As a dotli integrator, the host waits for an active TrUAPI prompt before opening login", async () => {
    // Given
    installTopbarDom();
    const [{ initTopBar }, { createBlockingModalCoordinator }] =
      await Promise.all([
        import("@dotli/ui/topbar"),
        import("@dotli/ui/blocking-modal-queue"),
      ]);
    const coordinator = createBlockingModalCoordinator();
    initTopBar(coordinator);
    const scope = coordinator.createScope();
    let releaseBlockingPrompt: (() => void) | null = null;
    const blockingPrompt = scope.enqueue(
      () =>
        new Promise<void>((resolve) => {
          releaseBlockingPrompt = resolve;
        }),
    );

    // When
    document.getElementById("auth-button")?.click();

    // Then
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(false);

    // When
    releaseBlockingPrompt?.();
    await blockingPrompt;

    // Then
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(true);

    document.getElementById("auth-modal-close")?.click();
    scope.dispose();
  });

  it("As a dotli integrator, the host opens host-global login from the topbar even when a product is loaded", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    const loginRequests: unknown[] = [];
    window.addEventListener("dotli:truapi-login-request", (event) => {
      loginRequests.push((event as CustomEvent).detail);
    });
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:product-loaded", {
        detail: { label: "localhost:3000" },
      }),
    );
    document.getElementById("auth-button")?.click();

    // Then
    expect(document.getElementById("auth-modal-title")?.textContent).toBe(
      "Login with Polkadot Mobile",
    );
    expect(loginRequests).toEqual([{ reason: undefined }]);
  });

  it("As a dotli integrator, the host emits a login request on the first auth button click", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    const loginRequests: unknown[] = [];
    window.addEventListener("dotli:truapi-login-request", (event) => {
      loginRequests.push((event as CustomEvent).detail);
    });
    initTopBar();

    (
      window as typeof window & { __dotliTruapiBridgeReady?: boolean }
    ).__dotliTruapiBridgeReady = true;

    // Then
    expect(
      document.getElementById("auth-button")?.hasAttribute("disabled"),
    ).toBe(false);

    // When
    document.getElementById("auth-button")?.click();

    // Then
    expect(loginRequests).toEqual([{ reason: undefined }]);
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(true);
  });

  it("As a dotli integrator, the host keeps the pairing modal open through an unrelated disconnected state", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Pairing",
          deeplink: "polkadotapp://pair?handshake=test",
          label: "Polkadot Web",
          dotSuffix: false,
          hostGlobal: true,
        },
      }),
    );
    // A bare disconnected state (e.g. a product core clearing its session)
    // must only update the badge, never tear down the pairing modal.
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: { tag: "Disconnected" },
      }),
    );

    // Then
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(true);
  });

  it("As a dotli integrator, the host keeps landing pairing presentation host-global", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Pairing",
          deeplink: "polkadotapp://pair?handshake=test",
          label: "Polkadot Web",
          dotSuffix: false,
          hostGlobal: true,
        },
      }),
    );

    // Then
    expect(document.getElementById("auth-modal-title")?.textContent).toBe(
      "Login with Polkadot Mobile",
    );
  });

  it("As a dotli integrator, the host cancels the in-flight login when the user closes the pairing modal", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    let cancels = 0;
    window.addEventListener("dotli:truapi-cancel-login", () => {
      cancels += 1;
    });

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Pairing",
          deeplink: "polkadotapp://pair?handshake=test",
          label: "localhost:3000",
        },
      }),
    );
    document.getElementById("auth-modal-close")?.click();

    // Then
    expect(cancels).toBe(1);
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(false);
    expect(document.getElementById("auth-modal-qr")?.children).toHaveLength(0);
  });

  it("As a dotli integrator, the host closes the pairing modal when the session connects", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    let cancels = 0;
    window.addEventListener("dotli:truapi-cancel-login", () => {
      cancels += 1;
    });

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Pairing",
          deeplink: "polkadotapp://pair?handshake=test",
          label: "localhost:3000",
        },
      }),
    );
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Connected",
          session: { connected: true, liteUsername: "pgherveou.04" },
        },
      }),
    );

    // Then
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(false);
    expect(cancels).toBe(0);
    expect(document.getElementById("auth-button")?.textContent).toBe("PG");
  });

  it("As a dotli integrator, the host replaces the pairing QR with login progress after wallet approval", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: {
          tag: "Pairing",
          deeplink: "polkadotapp://pair?handshake=test",
          label: "Polkadot Web",
        },
      }),
    );
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: { tag: "Authenticating" },
      }),
    );

    // Then
    expect(document.getElementById("auth-modal-qr")?.textContent).toContain(
      "Logging in...",
    );
    expect(document.querySelector("#auth-modal-qr .spinner")).not.toBeNull();
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(true);
  });

  it("As a dotli integrator, the host keeps the retry view for login failures", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:product-loaded", {
        detail: { label: "localhost:3000" },
      }),
    );
    window.dispatchEvent(
      new CustomEvent("dotli:truapi-auth-state", {
        detail: { tag: "LoginFailed", reason: "Host failure" },
      }),
    );

    // Then
    expect(document.getElementById("auth-modal-title")?.textContent).toBe(
      "Login with Polkadot Mobile",
    );
    expect(
      document
        .getElementById("auth-modal-backdrop")
        ?.classList.contains("open"),
    ).toBe(true);
    expect(document.getElementById("auth-modal-qr")?.textContent).toContain(
      "Retry",
    );
  });
});

describe("topbar boot rehydration", () => {
  it("As a dotli integrator, the host renders the persisted session badge on idle after init", async () => {
    // Given
    installTopbarDom();
    vi.stubGlobal("requestIdleCallback", (callback: () => void): number => {
      callback();
      return 0;
    });

    const { SHARED_CORE_SESSION_KEY } =
      await import("@dotli/protocol/auth-storage");
    const { SITE_ID } = await import("@dotli/config/config");
    // Opaque session blob plus the JSON UI-state cache the core-driven
    // authStateChanged callback persists alongside it in shared auth storage.
    sharedAuth.storage.set(`${SITE_ID}:${SHARED_CORE_SESSION_KEY}`, "0x0102");
    sharedAuth.storage.set(
      `${SITE_ID}:${SHARED_CORE_SESSION_KEY}:ui-state`,
      JSON.stringify({
        connected: true,
        publicKey:
          "0x000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f",
        liteUsername: "pgherveou.04",
        primaryUsername: "pgherveou.04",
      }),
    );

    // When
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    await flushMicrotasks();

    // Then
    expect(document.getElementById("auth-button")?.textContent).toBe("PG");
    expect(document.getElementById("user-popover-username")?.textContent).toBe(
      "pgherveou.04",
    );
  });

  it("As a dotli integrator, the host stays logged out when no session is persisted", async () => {
    // Given
    installTopbarDom();
    vi.stubGlobal("requestIdleCallback", (callback: () => void): number => {
      callback();
      return 0;
    });

    // When
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();

    // Then
    expect(
      document.getElementById("auth-button")?.querySelector(".user-badge"),
    ).toBeNull();
  });
});

describe("topbar permissions", () => {
  it("As a dotli integrator, the host renders one row per permission after changing a dropdown", async () => {
    // Given
    installTopbarDom();
    const { initTopBar } = await import("@dotli/ui/topbar");
    const { ALL_PERMISSIONS, registerPermissionAuthorizationProvider } =
      await import("@dotli/ui/permissions");
    const setPermissionAuthorizationStatus = vi.fn(async () => {});
    registerPermissionAuthorizationProvider("localhost:3000", {
      getPermissionAuthorizationStatuses: vi.fn(async (requests: unknown[]) =>
        requests.map(() => "NotDetermined" as const),
      ),
      setPermissionAuthorizationStatus,
    });
    initTopBar();

    // When
    window.dispatchEvent(
      new CustomEvent("dotli:product-loaded", {
        detail: { label: "localhost:3000" },
      }),
    );
    document.getElementById("permissions-button")?.click();
    await flushMicrotasks();

    // When
    document
      .querySelector<HTMLButtonElement>(".permissions-popover-select")
      ?.click();
    const allow = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".permissions-popover-menu-item",
      ),
    ).find((item) => item.textContent === "Allowed");
    allow?.click();
    await vi.waitFor(() => {
      expect(setPermissionAuthorizationStatus).toHaveBeenCalledTimes(1);
    });
    await flushMicrotasks();

    // Then
    expect(document.querySelectorAll(".permissions-popover-row")).toHaveLength(
      ALL_PERMISSIONS.length,
    );
  });
});

// Deterministic stand-in for the OS colour scheme, since happy-dom
// cannot evaluate prefers-color-scheme queries.
function stubColorScheme(initial: "light" | "dark"): {
  set: (scheme: "light" | "dark") => void;
} {
  let scheme = initial;
  const listeners = new Set<(e: Event) => void>();
  const mql = {
    get matches() {
      return scheme === "light";
    },
    media: "(prefers-color-scheme: light)",
    addEventListener: (_type: string, cb: (e: Event) => void) => {
      listeners.add(cb);
    },
    removeEventListener: (_type: string, cb: (e: Event) => void) => {
      listeners.delete(cb);
    },
  };
  vi.stubGlobal("matchMedia", () => mql);
  return {
    set: (next) => {
      scheme = next;
      for (const cb of listeners) {
        cb(new Event("change"));
      }
    },
  };
}

describe("topbar theme toggle", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-theme-pref");
  });

  function themeOption(pref: string): HTMLButtonElement | null {
    return document.querySelector<HTMLButtonElement>(
      `.theme-popover-option[data-theme-option="${pref}"]`,
    );
  }

  it("As a dotli user, the theme button opens a menu with the current theme checked", async () => {
    // Given
    installTopbarDom();
    stubColorScheme("dark");
    localStorage.setItem("dotli-theme", "light");
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    const btn = document.getElementById("theme-toggle");
    const popover = document.getElementById("theme-popover");

    // When
    btn?.click();

    // Then
    expect(popover?.classList.contains("open")).toBe(true);
    expect(btn?.getAttribute("aria-expanded")).toBe("true");
    expect(themeOption("light")?.getAttribute("aria-checked")).toBe("true");
    expect(themeOption("dark")?.getAttribute("aria-checked")).toBe("false");
    expect(themeOption("system")?.getAttribute("aria-checked")).toBe("false");
    expect(document.activeElement).toBe(themeOption("light"));
  });

  it("As a dotli user, selecting a theme from the menu applies and persists it", async () => {
    // Given
    installTopbarDom();
    stubColorScheme("light");
    localStorage.setItem("dotli-theme", "light");
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    const btn = document.getElementById("theme-toggle");
    const popover = document.getElementById("theme-popover");
    btn?.click();

    // When
    themeOption("dark")?.click();

    // Then
    expect(localStorage.getItem("dotli-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe(
      "dark",
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(themeOption("dark")?.getAttribute("aria-checked")).toBe("true");
    expect(popover?.classList.contains("open")).toBe(false);
    expect(btn?.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(btn);

    // When selecting System with the OS in light mode
    btn?.click();
    themeOption("system")?.click();

    // Then
    expect(localStorage.getItem("dotli-theme")).toBe("system");
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe(
      "system",
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("As a keyboard user, the theme menu supports arrow keys and Escape", async () => {
    // Given
    installTopbarDom();
    stubColorScheme("dark");
    localStorage.setItem("dotli-theme", "light");
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    const btn = document.getElementById("theme-toggle");
    const popover = document.getElementById("theme-popover");
    btn?.click();
    expect(document.activeElement).toBe(themeOption("light"));

    // When / Then: arrows move focus and wrap around the menu
    popover?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(document.activeElement).toBe(themeOption("dark"));
    popover?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
    );
    popover?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
    );
    expect(document.activeElement).toBe(themeOption("system"));
    popover?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Home", bubbles: true }),
    );
    expect(document.activeElement).toBe(themeOption("light"));

    // When / Then: Escape closes without changing the theme
    popover?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    expect(popover?.classList.contains("open")).toBe(false);
    expect(btn?.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(btn);
    expect(localStorage.getItem("dotli-theme")).toBe("light");
  });

  it("As a dotli user, clicking outside closes the theme menu", async () => {
    // Given
    installTopbarDom();
    stubColorScheme("dark");
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    const btn = document.getElementById("theme-toggle");
    const popover = document.getElementById("theme-popover");
    btn?.click();
    expect(popover?.classList.contains("open")).toBe(true);

    // When
    document.body.click();

    // Then
    expect(popover?.classList.contains("open")).toBe(false);
    expect(btn?.getAttribute("aria-expanded")).toBe("false");
  });

  it("As a dotli user, the System option follows OS theme changes", async () => {
    // Given
    installTopbarDom();
    const os = stubColorScheme("dark");
    localStorage.setItem("dotli-theme", "system");
    const { initTopBar } = await import("@dotli/ui/topbar");
    let changes = 0;
    const onThemeChanged = (): void => {
      changes += 1;
    };
    window.addEventListener("dotli:theme-changed", onThemeChanged);
    initTopBar();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    const changesAfterInit = changes;

    // When
    os.set("light");

    // Then
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(changes).toBe(changesAfterInit + 1);
    window.removeEventListener("dotli:theme-changed", onThemeChanged);
  });

  it("As a dotli user, an explicit theme ignores OS theme changes", async () => {
    // Given
    installTopbarDom();
    const os = stubColorScheme("light");
    localStorage.setItem("dotli-theme", "dark");
    const { initTopBar } = await import("@dotli/ui/topbar");
    initTopBar();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    // When
    os.set("dark");
    os.set("light");

    // Then
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe(
      "dark",
    );
  });

  it("As a dotli user, a fresh profile defaults to the System option", async () => {
    // Given
    installTopbarDom();
    stubColorScheme("light");
    const { initTopBar } = await import("@dotli/ui/topbar");

    // When
    initTopBar();

    // Then
    expect(localStorage.getItem("dotli-theme")).toBeNull();
    expect(document.documentElement.getAttribute("data-theme-pref")).toBe(
      "system",
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});
