import type { HttpTypes, MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import type { Command } from "../modules/blog/queries"
import type BlogService from "../modules/blog/service"

type RawComment = Omit<
  HttpTypes.AdminBlogComment,
  "author_name" | "replies" | "created_at"
> & {
  customer_id: string | null
  created_at: Date | string
  replies: (Omit<
    HttpTypes.AdminBlogComment,
    "author_name" | "replies" | "created_at"
  > & {
    customer_id: string | null
    created_at: Date | string
  })[]
}

const toAsciiDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))

export function safeDisplayName(customer?: {
  first_name?: string | null
  last_name?: string | null
}) {
  const name = [customer?.first_name, customer?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim()
  if (
    !name ||
    name.includes("@") ||
    /^\+?\d[\d\s-]{6,}$/.test(toAsciiDigits(name))
  ) {
    return "مشتری"
  }
  return name.slice(0, 80)
}

export async function sanitizeComments<T extends RawComment>(
  container: MedusaContainer,
  rows: T[],
  includeAdminFields: boolean
) {
  const customerIds = [
    ...new Set(
      rows
        .flatMap((row) => [
          row.customer_id,
          ...row.replies.map((r) => r.customer_id),
        ])
        .filter((id): id is string => Boolean(id))
    ),
  ]
  const names = new Map<string, string>()
  if (customerIds.length) {
    const customers = await container
      .resolve(Modules.CUSTOMER)
      .listCustomers(
        { id: customerIds },
        { select: ["id", "first_name", "last_name"] }
      )
    for (const customer of customers) {
      names.set(customer.id, safeDisplayName(customer))
    }
  }
  const project = (
    comment: Omit<RawComment, "replies">,
    replies: HttpTypes.StoreBlogComment[]
  ) => {
    const base: HttpTypes.StoreBlogComment = {
      id: comment.id,
      body: comment.body,
      author_name: comment.customer_id
        ? (names.get(comment.customer_id) ?? "مشتری")
        : "تحریریه",
      created_at:
        comment.created_at instanceof Date
          ? comment.created_at.toISOString()
          : String(comment.created_at),
      replies,
    }
    if (!includeAdminFields) return base
    return {
      ...base,
      post_id: comment.post_id,
      status: comment.status,
    } satisfies HttpTypes.AdminBlogComment
  }
  return rows.map((row) =>
    project(
      row,
      row.replies.map((reply) => project(reply, []))
    )
  )
}

const executeBlogStep = createStep(
  "execute-blog-command",
  async (command: Command, { container }) => {
    const blog = container.resolve<BlogService>("blog")
    const input = (command.input ?? {}) as Record<string, unknown>

    // Verify permissions, ownership and version before querying USER/PRODUCT so unauthorized callers cannot probe IDs.
    if (command.action === "create") {
      if (!command.actor?.access?.create) {
        throw new MedusaError(MedusaError.Types.FORBIDDEN, "Blog access denied")
      }
      if (input.product_ids !== undefined && !command.actor.access.products) {
        throw new MedusaError(
          MedusaError.Types.FORBIDDEN,
          "Product read permission required to assign related products"
        )
      }
    } else if (command.action === "update") {
      await blog.execute({ ...command, action: "assert-update" })
    }

    if (command.action === "update" && typeof input.owner_id === "string") {
      try {
        await container
          .resolve(Modules.USER)
          .retrieveUser(input.owner_id, { select: ["id"] })
      } catch {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "Selected owner user does not exist"
        )
      }
    }

    if (
      (command.action === "create" || command.action === "update") &&
      Array.isArray(input.product_ids) &&
      input.product_ids.length
    ) {
      const ids = input.product_ids as string[]
      const found = await container
        .resolve(Modules.PRODUCT)
        .listProducts({ id: ids }, { select: ["id"] })
      if (found.length !== ids.length) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "One or more related products do not exist"
        )
      }
    }

    if (command.action === "comment") {
      const customerId = command.actor?.id
      if (!customerId) {
        throw new MedusaError(
          MedusaError.Types.UNAUTHORIZED,
          "Customer login required"
        )
      }
      const customer = await container
        .resolve(Modules.CUSTOMER)
        .retrieveCustomer(customerId, { select: ["id", "has_account"] })
        .catch(() => null)
      if (!customer || customer.has_account === false) {
        throw new MedusaError(
          MedusaError.Types.FORBIDDEN,
          "A registered customer account is required to comment"
        )
      }
    }

    const result = await blog.execute(command)

    if (command.action === "comments") {
      result.comments = await sanitizeComments(container, result.comments, true)
    } else if (command.action === "moderate") {
      ;[result.comment] = await sanitizeComments(
        container,
        [result.comment],
        true
      )
    }

    return new StepResponse(result)
  }
)

export const blogWorkflow = createWorkflow(
  "blog-command-workflow",
  (input: Command) => new WorkflowResponse(executeBlogStep(input))
)
