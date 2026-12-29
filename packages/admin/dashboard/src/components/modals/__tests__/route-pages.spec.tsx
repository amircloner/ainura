// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createMemoryRouter, RouterProvider, Outlet } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { RouteDrawer } from "../route-drawer"
import { RouteFocusModal } from "../route-focus-modal"
import {
  RoutePageProvider,
  useRoutePageRegistry,
} from "../route-page-provider"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

const FakeShell = () => {
  const routePage = useRoutePageRegistry()
  const hasRoutePage = Boolean(routePage?.hasRoutePage)

  return (
    <div>
      <div
        data-testid="portal-slot"
        ref={routePage?.setPortalTarget}
        className={hasRoutePage ? "flex" : "hidden"}
      />
      <main data-testid="list-main" className={hasRoutePage ? "hidden" : ""}>
        <Outlet />
      </main>
    </div>
  )
}

describe("WordPress full-page create/edit routes", () => {
  afterEach(() => {
    cleanup()
  })

  it("portals RouteFocusModal into the shell slot, hides main list, and closes back cleanly", () => {
    const router = createMemoryRouter(
      [
        {
          element: (
            <RoutePageProvider>
              <FakeShell />
            </RoutePageProvider>
          ),
          children: [
            {
              path: "/products",
              element: (
                <div>
                  <p>Products List</p>
                  <Outlet />
                </div>
              ),
              children: [
                {
                  path: "create",
                  element: (
                    <RouteFocusModal>
                      <RouteFocusModal.Header>
                        <RouteFocusModal.Title>
                          Create Product Page
                        </RouteFocusModal.Title>
                      </RouteFocusModal.Header>
                      <RouteFocusModal.Body>Editor Body</RouteFocusModal.Body>
                      <RouteFocusModal.Footer>
                        <RouteFocusModal.Close asChild>
                          <button type="button">Cancel Form</button>
                        </RouteFocusModal.Close>
                      </RouteFocusModal.Footer>
                    </RouteFocusModal>
                  ),
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/products/create"] }
    )

    render(<RouterProvider router={router} />)

    expect(screen.getByTestId("list-main").className).toContain("hidden")
    expect(screen.getByTestId("portal-slot").className).toContain("flex")
    expect(screen.getByTestId("portal-slot").textContent).toContain(
      "Create Product Page"
    )
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Cancel Form" }))
    expect(router.state.location.pathname).toBe("/products")
    expect(screen.getByTestId("list-main").className).not.toContain("hidden")
  })

  it("renders RouteDrawer as a full centered metabox page without a dialog", () => {
    const router = createMemoryRouter(
      [
        {
          element: (
            <RoutePageProvider>
              <FakeShell />
            </RoutePageProvider>
          ),
          children: [
            {
              path: "/brands",
              element: (
                <div>
                  <p>Brands List</p>
                  <Outlet />
                </div>
              ),
              children: [
                {
                  path: "create",
                  element: (
                    <RouteDrawer>
                      <RouteDrawer.Header>
                        <RouteDrawer.Title>Create Brand</RouteDrawer.Title>
                      </RouteDrawer.Header>
                      <RouteDrawer.Body>Brand Form</RouteDrawer.Body>
                    </RouteDrawer>
                  ),
                },
              ],
            },
          ],
        },
      ],
      { initialEntries: ["/brands/create"] }
    )

    render(<RouterProvider router={router} />)

    expect(screen.getByTestId("portal-slot").textContent).toContain(
      "Create Brand"
    )
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "actions.back" }))
    expect(router.state.location.pathname).toBe("/brands")
  })
})
