import { Button, clx } from "@medusajs/ui"
import { Link, NavLink, Outlet, useMatch } from "react-router-dom"
import { AccessDenied } from "../../components/authentication/route-permission-guard"
import { PermissionGuard } from "../../components/common/permission-guard"
import { useBlogAccess } from "../../hooks/api/blog"

export function Component() {
  const { access, isPending, isInstalled, error } = useBlogAccess()
  const page = useMatch("/blog/:page")?.params.page?.toLowerCase()
  if (isPending) return <p role="status">در حال بررسی دسترسی…</p>
  if (!isInstalled) return <p role="alert">ماژول نوشته‌ها نصب نشده است.</p>
  if (error) throw error

  const terms = access?.read || access?.taxonomy
  const allowed = page === "categories" || page === "tags"
    ? terms
    : page === "comments"
      ? access?.comments
      : page === "new" ? access?.create : access?.read
  if (!allowed) return <AccessDenied />

  return (
    <div dir="rtl" lang="fa" className="flex min-w-0 flex-col gap-4">
      <nav aria-label="مدیریت مجله" className="flex flex-wrap items-center gap-2">
        {access?.read && <Tab to="/blog" label="نوشته‌ها" />}
        {terms && <Tab to="/blog/categories" label="دسته‌ها" />}
        {terms && <Tab to="/blog/tags" label="برچسب‌ها" />}
        {access?.comments && <Tab to="/blog/comments" label="دیدگاه‌ها" />}
        {access?.create && page !== "new" && (
          <PermissionGuard permission="blog_post:create">
            <Button className="ms-auto" asChild>
              <Link to="/blog/new">افزودن نوشته</Link>
            </Button>
          </PermissionGuard>
        )}
      </nav>
      <Outlet />
    </div>
  )
}

function Tab({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      end
      to={to}
      className={({ isActive }) => clx(
        "txt-small-plus rounded-md px-3 py-2 hover:bg-ui-bg-base-hover",
        isActive ? "bg-ui-bg-base shadow-elevation-card-rest" : "text-ui-fg-subtle"
      )}
    >
      {label}
    </NavLink>
  )
}
