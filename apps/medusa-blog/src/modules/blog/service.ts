import type { SqlEntityManager } from "@medusajs/framework/mikro-orm/postgresql"
import type { Context, HttpTypes } from "@medusajs/framework/types"
import {
  InjectManager,
  MedusaContext,
  MedusaService,
} from "@medusajs/framework/utils"
import {
  createComment,
  listAdminComments,
  listStoreComments,
  moderateComment,
} from "./comments"
import BlogComment from "./models/blog-comment"
import BlogPost from "./models/blog-post"
import BlogRevision from "./models/blog-revision"
import BlogRevisionTerm from "./models/blog-revision-term"
import BlogSlug from "./models/blog-slug"
import BlogTerm from "./models/blog-term"
import {
  assertCanUpdatePost,
  createPost,
  listRevisions,
  postAction,
  updatePost,
} from "./posts"
import {
  adminPosts,
  type Command,
  conflict,
  type DB,
  invalid,
  listTerms,
  requireAccess,
  storePosts,
} from "./queries"
import { isUniqueError, seedDefaultCategory } from "./shared"
import { createTerm, deleteTerm, updateTerm } from "./taxonomy"

const READ_ONLY_ACTIONS = new Set([
  "list",
  "retrieve",
  "preview",
  "revisions",
  "terms",
  "comments",
  "store-posts",
  "store-post",
  "store-terms",
  "store-comments",
  "assert-update",
])

export default class BlogService extends MedusaService({
  BlogPost,
  BlogRevision,
  BlogRevisionTerm,
  BlogSlug,
  BlogTerm,
  BlogComment,
}) {
  @InjectManager()
  async execute(
    command: Command,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<any> {
    const knex = (sharedContext.manager as SqlEntityManager).getKnex()
    try {
      if (READ_ONLY_ACTIONS.has(command.action)) {
        return await this.run(knex, command)
      }
      return await knex.transaction((trx) => this.run(trx, command))
    } catch (error) {
      if (isUniqueError(error)) {
        throw conflict("A blog resource with this unique value already exists")
      }
      throw error
    }
  }

  private async run(db: DB, command: Command) {
    switch (command.action) {
      case "seed":
        return await seedDefaultCategory(db)
      case "store-posts":
      case "store-post":
        return await storePosts(db, command)
      case "store-terms":
        return await listTerms(db, command)
      case "store-comments":
        return await listStoreComments(
          db,
          command.id!,
          (command.input ?? {}) as HttpTypes.BlogListParams
        )
      case "comment":
        return await createComment(
          db,
          command.id!,
          command.actor!,
          command.input as HttpTypes.StoreCreateBlogComment
        )
      case "terms":
        requireAccess(
          command.actor?.access?.read || command.actor?.access?.taxonomy
        )
        return await listTerms(db, command)
      case "create-term":
        requireAccess(command.actor?.access?.taxonomy)
        return await createTerm(
          db,
          command.kind!,
          command.input as HttpTypes.AdminCreateBlogTerm
        )
      case "update-term":
        requireAccess(command.actor?.access?.taxonomy)
        return await updateTerm(
          db,
          command.kind!,
          command.id!,
          command.input as HttpTypes.AdminUpdateBlogTerm
        )
      case "delete-term":
        requireAccess(command.actor?.access?.taxonomy)
        return await deleteTerm(db, command.kind!, command.id!)
      case "list":
        requireAccess(command.actor?.access?.read)
        return await adminPosts(
          db,
          command.actor!,
          (command.input ?? {}) as HttpTypes.AdminBlogPostParams
        )
      case "retrieve":
      case "preview":
        requireAccess(command.actor?.access?.read)
        return await adminPosts(db, command.actor!, {}, command.id!)
      case "revisions":
        requireAccess(command.actor?.access?.read)
        return await listRevisions(
          db,
          command.actor!,
          command.id!,
          (command.input ?? {}) as HttpTypes.BlogListParams
        )
      case "assert-update":
        return await assertCanUpdatePost(
          db,
          command.actor!,
          command.id!,
          command.input as HttpTypes.AdminUpdateBlogPost
        )
      case "create":
        requireAccess(command.actor?.access?.create)
        return await createPost(
          db,
          command.actor!,
          command.input as HttpTypes.AdminCreateBlogPost
        )
      case "update":
        requireAccess(command.actor?.access?.update)
        return await updatePost(
          db,
          command.actor!,
          command.id!,
          command.input as HttpTypes.AdminUpdateBlogPost
        )
      case "publish":
      case "schedule":
      case "unpublish":
      case "cancel-schedule":
      case "trash":
      case "restore":
      case "restore-revision":
        return await postAction(
          db,
          command.actor!,
          command.id!,
          command.action,
          command.input as HttpTypes.AdminBlogActionPayload
        )
      case "comments":
        requireAccess(command.actor?.access?.comments)
        return await listAdminComments(
          db,
          (command.input ?? {}) as HttpTypes.AdminBlogCommentParams
        )
      case "moderate":
        requireAccess(command.actor?.access?.comments)
        return await moderateComment(
          db,
          command.id!,
          command.input as HttpTypes.AdminModerateBlogComment
        )
      default:
        throw invalid(`Unsupported blog action: ${command.action}`)
    }
  }
}
