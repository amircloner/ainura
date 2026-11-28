import { LockMode } from "@medusajs/framework/mikro-orm/core"
import type { SqlEntityManager } from "@medusajs/framework/mikro-orm/postgresql"
import {
  Context,
  DAL,
  InferEntityType,
  InternalModuleDeclaration,
  IStoreModuleService,
  ModulesSdkTypes,
  RestoreReturn,
  SoftDeleteReturn,
  StoreTypes,
} from "@medusajs/framework/types"
import {
  EmitEvents,
  getDuplicates,
  InjectManager,
  InjectTransactionManager,
  isDuplicateError,
  isString,
  MedusaContext,
  MedusaError,
  MedusaService,
  normalizeCurrencyCode,
  promiseAll,
  removeUndefined,
} from "@medusajs/framework/utils"

import {
  Store,
  StoreCurrency,
  StoreLocale,
  StorefrontColor,
  StorefrontPage,
  StorefrontPublication,
  StorefrontSection,
} from "@models"
import { UpdateStoreInput } from "@types"
import {
  invalidStorefrontData,
  storefrontPageFields,
  storefrontSectionFields,
} from "./storefront-content"

type PageUpdate = Partial<StoreTypes.StorefrontPageDTO>
type SectionUpdate = Partial<StoreTypes.StorefrontSectionDTO>
type SelectorUpdate<T> = { selector: Record<string, unknown>; data: T | T[] }

const publicationConflict = (message: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, message)

const reservedPage = (page: StoreTypes.StorefrontPageDTO) =>
  page.page_type === "home" ||
  page.page_type === "global" ||
  page.page_type === "template"

type InjectedDependencies = {
  baseRepository: DAL.RepositoryService
  storeService: ModulesSdkTypes.IMedusaInternalService<any>
  storefrontPageService: ModulesSdkTypes.IMedusaInternalService<
    InferEntityType<typeof StorefrontPage>
  >
  storefrontSectionService: ModulesSdkTypes.IMedusaInternalService<
    InferEntityType<typeof StorefrontSection>
  >
  storefrontPublicationService: ModulesSdkTypes.IMedusaInternalService<
    InferEntityType<typeof StorefrontPublication>
  >
}

export default class StoreModuleService
  extends MedusaService<{
    Store: { dto: StoreTypes.StoreDTO }
    StoreCurrency: { dto: StoreTypes.StoreCurrencyDTO }
    StoreLocale: { dto: StoreTypes.StoreLocaleDTO }
    StorefrontPage: { dto: StoreTypes.StorefrontPageDTO }
    StorefrontPublication: { dto: StoreTypes.StorefrontPublicationDTO }
    StorefrontSection: { dto: StoreTypes.StorefrontSectionDTO }
    StorefrontColor: { dto: StoreTypes.StorefrontColorDTO }
  }>({
    Store,
    StoreCurrency,
    StoreLocale,
    StorefrontPage,
    StorefrontPublication,
    StorefrontSection,
    StorefrontColor,
  })
  implements IStoreModuleService
{
  protected baseRepository_: DAL.RepositoryService
  protected readonly storeService_: ModulesSdkTypes.IMedusaInternalService<
    InferEntityType<typeof Store>
  >
  private readonly storefrontPageService_: InjectedDependencies["storefrontPageService"]
  private readonly storefrontSectionService_: InjectedDependencies["storefrontSectionService"]
  private readonly storefrontPublicationService_: InjectedDependencies["storefrontPublicationService"]

  constructor(
    {
      baseRepository,
      storeService,
      storefrontPageService,
      storefrontSectionService,
      storefrontPublicationService,
    }: InjectedDependencies,
    protected readonly moduleDeclaration: InternalModuleDeclaration
  ) {
    // @ts-ignore
    super(...arguments)
    this.baseRepository_ = baseRepository
    this.storeService_ = storeService
    this.storefrontPageService_ = storefrontPageService
    this.storefrontSectionService_ = storefrontSectionService
    this.storefrontPublicationService_ = storefrontPublicationService
  }

  // @ts-expect-error MedusaService declares generated methods as properties.
  createStorefrontPages(
    data: PageUpdate[],
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontPageDTO[]>
  createStorefrontPages(
    data: PageUpdate,
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontPageDTO>
  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async createStorefrontPages(
    data: PageUpdate | PageUpdate[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const pages = (Array.isArray(data) ? data : [data]).map((page) => ({
      ...storefrontPageFields({
        slug: page.slug!,
        title: page.title!,
        subtitle: page.subtitle,
        page_type: page.page_type ?? "landing",
        config: page.config,
      }),
      is_active: page.is_active ?? true,
      metadata: page.metadata,
      draft_version: 1,
    }))
    const result = await this.storefrontPageService_.create(
      pages,
      sharedContext
    )
    return await this.baseRepository_.serialize<
      StoreTypes.StorefrontPageDTO[] | StoreTypes.StorefrontPageDTO
    >(Array.isArray(data) ? result : result[0])
  }

  // @ts-expect-error MedusaService declares generated methods as properties.
  updateStorefrontPages(
    data:
      PageUpdate[] | SelectorUpdate<PageUpdate> | SelectorUpdate<PageUpdate>[],
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontPageDTO[]>
  updateStorefrontPages(
    data: PageUpdate,
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontPageDTO>
  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async updateStorefrontPages(
    data:
      | PageUpdate
      | SelectorUpdate<PageUpdate>
      | (PageUpdate | SelectorUpdate<PageUpdate>)[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const entries = Array.isArray(data) ? data : [data]
    if (entries.some((entry) => "selector" in entry || !entry.id)) {
      throw invalidStorefrontData(
        "Storefront page updates require explicit IDs"
      )
    }
    const updates = entries as (PageUpdate & { id: string })[]
    if (new Set(updates.map(({ id }) => id)).size !== updates.length) {
      throw invalidStorefrontData("Duplicate storefront page ID")
    }
    const current = await this.lockStorefrontPages(
      updates.map(({ id }) => id),
      sharedContext
    )

    const patches = updates.map((page) => {
      const previous = current.get(page.id)!
      const fields = storefrontPageFields({
        ...previous,
        ...removeUndefined(page),
      })
      if (
        (reservedPage(previous) &&
          (previous.slug !== fields.slug ||
            previous.page_type !== fields.page_type)) ||
        (!reservedPage(previous) &&
          (fields.page_type === "home" ||
            fields.page_type === "global" ||
            fields.page_type === "template"))
      ) {
        throw invalidStorefrontData(
          "Reserved storefront page identifiers cannot change"
        )
      }
      return {
        id: page.id,
        ...fields,
        is_active: page.is_active,
        metadata: page.metadata,
        draft_version: previous.draft_version + 1,
      }
    })
    const result = await this.storefrontPageService_.update(
      patches.map(({ config, ...patch }) => removeUndefined(patch)),
      sharedContext
    )
    // The generated update merges JSON objects; a supplied config replaces it.
    const configById = new Map(
      patches.map(({ id, config }) => [id, { ...config }])
    )
    for (const page of result) {
      page.config = configById.get(page.id)!
    }
    return await this.baseRepository_.serialize<
      StoreTypes.StorefrontPageDTO[] | StoreTypes.StorefrontPageDTO
    >(Array.isArray(data) ? result : result[0])
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async softDeleteStorefrontPages<T extends string = string>(
    ids: string | string[] | object | object[],
    config?: SoftDeleteReturn<T>,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<Record<string, string[]> | void> {
    await this.assertStorefrontPagesDeletable(
      this.storefrontIds(ids),
      sharedContext
    )
    return await super.softDeleteStorefrontPages(ids, config, sharedContext)
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async deleteStorefrontPages(
    ids: string | string[] | object | object[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    await this.assertStorefrontPagesDeletable(
      this.storefrontIds(ids),
      sharedContext
    )
    await super.deleteStorefrontPages(ids, sharedContext)
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async restoreStorefrontPages<T extends string = string>(
    ids: string | string[] | object | object[],
    config?: RestoreReturn<T>,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<Record<string, string[]> | void> {
    const pages = await this.lockStorefrontPages(
      this.storefrontIds(ids),
      sharedContext,
      true
    )
    if ([...pages.values()].some((page) => !page.deleted_at)) {
      throw invalidStorefrontData(
        "Only deleted storefront pages can be restored"
      )
    }
    const result = await super.restoreStorefrontPages(
      ids,
      config,
      sharedContext
    )
    await this.bumpStorefrontDrafts(pages, sharedContext)
    return result
  }

  // @ts-expect-error MedusaService declares generated methods as properties.
  createStorefrontSections(
    data: SectionUpdate[],
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontSectionDTO[]>
  createStorefrontSections(
    data: SectionUpdate,
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontSectionDTO>
  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async createStorefrontSections(
    data: SectionUpdate | SectionUpdate[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const sections = (Array.isArray(data) ? data : [data]).map((section) => ({
      page_id: section.page_id!,
      ...storefrontSectionFields({
        ...section,
        type: section.type!,
        rank: section.rank ?? 0,
      }),
      is_active: section.is_active ?? true,
      metadata: section.metadata,
    }))
    const pages = await this.lockStorefrontPages(
      sections.map(({ page_id }) => page_id),
      sharedContext
    )
    const result = await this.storefrontSectionService_.create(
      sections,
      sharedContext
    )
    await this.bumpStorefrontDrafts(pages, sharedContext)
    return await this.baseRepository_.serialize<
      StoreTypes.StorefrontSectionDTO[] | StoreTypes.StorefrontSectionDTO
    >(Array.isArray(data) ? result : result[0])
  }

  // @ts-expect-error MedusaService declares generated methods as properties.
  updateStorefrontSections(
    data:
      | SectionUpdate[]
      | SelectorUpdate<SectionUpdate>
      | SelectorUpdate<SectionUpdate>[],
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontSectionDTO[]>
  updateStorefrontSections(
    data: SectionUpdate,
    sharedContext?: Context
  ): Promise<StoreTypes.StorefrontSectionDTO>
  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async updateStorefrontSections(
    data:
      | SectionUpdate
      | SelectorUpdate<SectionUpdate>
      | (SectionUpdate | SelectorUpdate<SectionUpdate>)[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const entries = Array.isArray(data) ? data : [data]
    if (entries.some((entry) => "selector" in entry || !entry.id)) {
      throw invalidStorefrontData(
        "Storefront section updates require explicit IDs"
      )
    }
    const updates = entries as (SectionUpdate & { id: string })[]
    const ids = updates.map(({ id }) => id)
    if (new Set(ids).size !== ids.length) {
      throw invalidStorefrontData("Duplicate storefront section ID")
    }
    const { pages, sections } = await this.lockSectionPages(ids, sharedContext)
    const current = new Map(sections.map((section) => [section.id, section]))
    const patches = updates.map((section) => {
      const previous = current.get(section.id)
      if (
        !previous ||
        (section.page_id !== undefined && previous.page_id !== section.page_id)
      ) {
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          `Storefront section ${section.id} was not found on the requested page`
        )
      }
      return {
        id: section.id,
        ...storefrontSectionFields({
          ...previous,
          ...removeUndefined(section),
        }),
        is_active: section.is_active,
        metadata: section.metadata,
      }
    })
    const result = await this.storefrontSectionService_.update(
      patches.map(({ config, ...patch }) => removeUndefined(patch)),
      sharedContext
    )
    const configById = new Map(
      patches.map(({ id, config }) => [id, { ...config }])
    )
    for (const section of result) {
      section.config = configById.get(section.id)!
    }
    await this.bumpStorefrontDrafts(pages, sharedContext)
    return await this.baseRepository_.serialize<
      StoreTypes.StorefrontSectionDTO[] | StoreTypes.StorefrontSectionDTO
    >(Array.isArray(data) ? result : result[0])
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async deleteStorefrontSections(
    ids: string | string[] | object | object[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const { pages } = await this.lockSectionPages(
      this.storefrontIds(ids),
      sharedContext
    )
    await super.deleteStorefrontSections(ids, sharedContext)
    await this.bumpStorefrontDrafts(pages, sharedContext)
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async softDeleteStorefrontSections<T extends string = string>(
    ids: string | string[] | object | object[],
    config?: SoftDeleteReturn<T>,
    @MedusaContext() sharedContext: Context = {},
    pageId?: string
  ): Promise<Record<string, string[]> | void> {
    const { pages } = await this.lockSectionPages(
      this.storefrontIds(ids),
      sharedContext,
      pageId
    )
    const result = await super.softDeleteStorefrontSections(
      ids,
      config,
      sharedContext
    )
    await this.bumpStorefrontDrafts(pages, sharedContext)
    return result
  }

  @InjectTransactionManager()
  // @ts-expect-error MedusaService declares generated methods as properties.
  async restoreStorefrontSections<T extends string = string>(
    ids: string | string[] | object | object[],
    config?: RestoreReturn<T>,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<Record<string, string[]> | void> {
    const { pages } = await this.lockSectionPages(
      this.storefrontIds(ids),
      sharedContext,
      undefined,
      true
    )
    const result = await super.restoreStorefrontSections(
      ids,
      config,
      sharedContext
    )
    await this.bumpStorefrontDrafts(pages, sharedContext)
    return result
  }

  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async reorderStorefrontSections(
    pageId: string,
    sectionIds: string[],
    @MedusaContext() sharedContext: Context = {}
  ) {
    const pages = await this.lockStorefrontPages([pageId], sharedContext)
    const sections = await this.listStorefrontSections(
      { page_id: pageId },
      {},
      sharedContext
    )
    const ids = new Set(sectionIds)
    if (
      ids.size !== sectionIds.length ||
      ids.size !== sections.length ||
      sections.some(({ id }) => !ids.has(id))
    ) {
      throw invalidStorefrontData(
        "Reorder must include every section on the page exactly once"
      )
    }
    const result = await this.storefrontSectionService_.update(
      sectionIds.map((id, rank) => ({ id, rank })),
      sharedContext
    )
    await this.bumpStorefrontDrafts(pages, sharedContext)
    const serialized =
      await this.baseRepository_.serialize<StoreTypes.StorefrontSectionDTO[]>(
        result
      )
    return serialized.sort((a, b) => a.rank - b.rank)
  }

  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async publishStorefrontPage(
    id: string,
    draftVersion: number,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<StoreTypes.StorefrontPublicationDTO> {
    const page = (await this.lockStorefrontPages([id], sharedContext)).get(id)!
    if (page.draft_version !== draftVersion) {
      throw publicationConflict(
        "Storefront draft changed; reload it before publishing"
      )
    }
    const sections = await this.listStorefrontSections(
      { page_id: id, is_active: true },
      { order: { rank: "ASC", id: "ASC" }, options: { refresh: true } },
      sharedContext
    )
    if (page.page_type === "home" && !sections.length) {
      throw invalidStorefrontData(
        "The home page requires at least one active section"
      )
    }
    const { config, ...fields } = storefrontPageFields(page)
    const snapshot = {
      config,
      sections: sections.map((section) => ({
        id: section.id,
        ...storefrontSectionFields(section),
      })),
    }
    const data = {
      ...fields,
      page_id: id,
      draft_version: draftVersion,
      published_at: new Date(),
      is_active: true,
    }
    const [previous] = await this.listStorefrontPublications(
      { page_id: id },
      { options: { refresh: true } },
      sharedContext
    )

    try {
      const publication = previous
        ? await this.storefrontPublicationService_.update(
            { id: previous.id, ...data },
            sharedContext
          )
        : await this.storefrontPublicationService_.create(
            { ...data, snapshot },
            sharedContext
          )
      publication.snapshot = snapshot
      await (sharedContext.transactionManager as SqlEntityManager).flush()
      return await this.baseRepository_.serialize<StoreTypes.StorefrontPublicationDTO>(
        publication
      )
    } catch (error) {
      if (isDuplicateError(error as Error & { code?: string })) {
        throw publicationConflict("This storefront slug is already published")
      }
      throw error
    }
  }

  @InjectManager()
  @EmitEvents()
  @InjectTransactionManager()
  async unpublishStorefrontPage(
    id: string,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<StoreTypes.StorefrontPublicationDTO | undefined> {
    await this.lockStorefrontPages([id], sharedContext)
    const [publication] = await this.listStorefrontPublications(
      { page_id: id },
      { options: { refresh: true } },
      sharedContext
    )
    if (!publication?.is_active) return publication

    const inactive = await this.storefrontPublicationService_.update(
      { id: publication.id, is_active: false },
      sharedContext
    )
    return await this.baseRepository_.serialize<StoreTypes.StorefrontPublicationDTO>(
      inactive
    )
  }

  private async lockStorefrontPages(
    ids: string[],
    sharedContext: Context,
    withDeleted = false
  ) {
    if (ids.some((id) => !id || typeof id !== "string")) {
      throw invalidStorefrontData("Storefront page IDs are required")
    }
    const uniqueIds = [...new Set(ids)]
    if (!uniqueIds.length)
      return new Map<string, StoreTypes.StorefrontPageDTO>()

    // Lock in a stable order for batches and refresh after waiting for another writer.
    const pages = await this.listStorefrontPages(
      { id: uniqueIds },
      {
        withDeleted,
        order: { id: "ASC" },
        options: { refresh: true, lockMode: LockMode.PESSIMISTIC_WRITE },
      },
      sharedContext
    )
    if (pages.length !== uniqueIds.length) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Storefront page was not found"
      )
    }
    return new Map(pages.map((page) => [page.id, page]))
  }

  private async lockSectionPages(
    ids: string[],
    sharedContext: Context,
    pageId?: string,
    withDeleted = false
  ) {
    if (!ids.length)
      return {
        pages: new Map<string, StoreTypes.StorefrontPageDTO>(),
        sections: [],
      }
    const findSections = () =>
      this.listStorefrontSections(
        { id: ids },
        { withDeleted, options: { refresh: true } },
        sharedContext
      )
    const sections = pageId === undefined ? await findSections() : []
    const pages = await this.lockStorefrontPages(
      pageId === undefined ? sections.map(({ page_id }) => page_id) : [pageId],
      sharedContext
    )
    const current = await findSections()
    if (
      current.length !== new Set(ids).size ||
      current.some(
        ({ page_id }) =>
          !pages.has(page_id) || (pageId !== undefined && page_id !== pageId)
      )
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Storefront section was not found on the requested page"
      )
    }
    return { pages, sections: current }
  }

  private async bumpStorefrontDrafts(
    pages: Map<string, StoreTypes.StorefrontPageDTO>,
    sharedContext: Context
  ) {
    await this.storefrontPageService_.update(
      [...pages.values()].map(({ id, draft_version }) => ({
        id,
        draft_version: draft_version + 1,
      })),
      sharedContext
    )
  }

  private async assertStorefrontPagesDeletable(
    ids: string[],
    sharedContext: Context
  ) {
    const pages = await this.lockStorefrontPages(ids, sharedContext)
    if ([...pages.values()].some(reservedPage)) {
      throw invalidStorefrontData("Reserved storefront pages cannot be deleted")
    }
    if (
      ids.length &&
      (
        await this.listStorefrontPublications(
          { page_id: ids, is_active: true },
          { take: 1 },
          sharedContext
        )
      ).length
    ) {
      throw publicationConflict(
        "Unpublish storefront pages before deleting them"
      )
    }
  }

  private storefrontIds(input: string | string[] | object | object[]) {
    return (Array.isArray(input) ? input : [input]).map((id) => {
      if (typeof id !== "string")
        throw invalidStorefrontData("Storefront mutations require string IDs")
      return id
    })
  }

  // @ts-expect-error
  async createStores(
    data: StoreTypes.CreateStoreDTO[],
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO[]>
  // @ts-expect-error
  async createStores(
    data: StoreTypes.CreateStoreDTO,
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO>

  @InjectManager()
  @EmitEvents()
  // @ts-expect-error
  async createStores(
    data: StoreTypes.CreateStoreDTO | StoreTypes.CreateStoreDTO[],
    @MedusaContext() sharedContext: Context = {}
  ): Promise<StoreTypes.StoreDTO | StoreTypes.StoreDTO[]> {
    const input = Array.isArray(data) ? data : [data]

    const result = await this.create_(input, sharedContext)

    return await this.baseRepository_.serialize<StoreTypes.StoreDTO[]>(
      Array.isArray(data) ? result : result[0]
    )
  }

  @InjectTransactionManager()
  async create_(
    data: StoreTypes.CreateStoreDTO[],
    @MedusaContext() sharedContext: Context = {}
  ): Promise<InferEntityType<typeof Store>[]> {
    let normalizedInput = StoreModuleService.normalizeInput(data)
    StoreModuleService.validateCreateRequest(normalizedInput)

    return (
      await this.storeService_.upsertWithReplace(
        normalizedInput,
        { relations: ["supported_currencies", "supported_locales"] },
        sharedContext
      )
    ).entities
  }

  async upsertStores(
    data: StoreTypes.UpsertStoreDTO[],
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO[]>
  async upsertStores(
    data: StoreTypes.UpsertStoreDTO,
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO>

  @InjectManager()
  @EmitEvents()
  async upsertStores(
    data: StoreTypes.UpsertStoreDTO | StoreTypes.UpsertStoreDTO[],
    @MedusaContext() sharedContext: Context = {}
  ): Promise<StoreTypes.StoreDTO | StoreTypes.StoreDTO[]> {
    const result = await this.upsertStores_(data, sharedContext)

    return await this.baseRepository_.serialize<
      StoreTypes.StoreDTO[] | StoreTypes.StoreDTO
    >(Array.isArray(data) ? result : result[0])
  }

  @InjectTransactionManager()
  protected async upsertStores_(
    data: StoreTypes.UpsertStoreDTO | StoreTypes.UpsertStoreDTO[],
    @MedusaContext() sharedContext: Context = {}
  ): Promise<InferEntityType<typeof Store>[]> {
    const input = Array.isArray(data) ? data : [data]
    const forUpdate = input.filter(
      (store): store is UpdateStoreInput => !!store.id
    )
    const forCreate = input.filter(
      (store): store is StoreTypes.CreateStoreDTO => !store.id
    )

    const operations: Promise<InferEntityType<typeof Store>[]>[] = []

    if (forCreate.length) {
      operations.push(this.create_(forCreate, sharedContext))
    }
    if (forUpdate.length) {
      operations.push(this.update_(forUpdate, sharedContext))
    }

    const result = (await promiseAll(operations)).flat()

    return result
  }

  // @ts-expect-error
  async updateStores(
    id: string,
    data: StoreTypes.UpdateStoreDTO,
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO>
  // @ts-expect-error
  async updateStores(
    selector: StoreTypes.FilterableStoreProps,
    data: StoreTypes.UpdateStoreDTO,
    sharedContext?: Context
  ): Promise<StoreTypes.StoreDTO[]>

  @InjectManager()
  @EmitEvents()
  // @ts-expect-error
  async updateStores(
    idOrSelector: string | StoreTypes.FilterableStoreProps,
    data: StoreTypes.UpdateStoreDTO,
    @MedusaContext() sharedContext: Context = {}
  ): Promise<StoreTypes.StoreDTO | StoreTypes.StoreDTO[]> {
    let normalizedInput: UpdateStoreInput[] = []
    if (isString(idOrSelector)) {
      normalizedInput = [{ id: idOrSelector, ...data }]
    } else {
      const stores = await this.storeService_.list(
        idOrSelector,
        {},
        sharedContext
      )

      normalizedInput = stores.map((store) => ({
        id: store.id,
        ...data,
      }))
    }

    const updateResult = await this.update_(normalizedInput, sharedContext)

    const stores = await this.baseRepository_.serialize<
      StoreTypes.StoreDTO[] | StoreTypes.StoreDTO
    >(updateResult)

    return isString(idOrSelector) ? stores[0] : stores
  }

  @InjectTransactionManager()
  protected async update_(
    data: UpdateStoreInput[],
    @MedusaContext() sharedContext: Context = {}
  ): Promise<InferEntityType<typeof Store>[]> {
    const normalizedInput = StoreModuleService.normalizeInput(data)
    StoreModuleService.validateUpdateRequest(normalizedInput)

    return (
      await this.storeService_.upsertWithReplace(
        normalizedInput,
        { relations: ["supported_currencies", "supported_locales"] },
        sharedContext
      )
    ).entities
  }

  private static normalizeInput<T extends StoreTypes.UpdateStoreDTO>(
    stores: T[]
  ): T[] {
    return stores.map((store) =>
      removeUndefined({
        ...store,
        supported_currencies: store.supported_currencies?.map((c) => ({
          ...c,
          currency_code: normalizeCurrencyCode(c.currency_code),
        })),
        name: store.name?.trim(),
      })
    )
  }

  private static validateCreateRequest(
    stores: StoreTypes.CreateStoreDTO[] | StoreTypes.UpdateStoreDTO[]
  ) {
    for (const store of stores) {
      if (store.supported_currencies?.length) {
        StoreModuleService.validateUnique(
          store.supported_currencies.map((currency) => currency.currency_code),
          "currency"
        )

        let seenDefault = false
        store.supported_currencies.forEach((currency) => {
          if (currency.is_default) {
            if (seenDefault) {
              throw new MedusaError(
                MedusaError.Types.INVALID_DATA,
                `Only one default currency is allowed`
              )
            }
            seenDefault = true
          }
        })

        if (!seenDefault) {
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            `There should be a default currency set for the store`
          )
        }
      }

      if (store.supported_locales?.length) {
        StoreModuleService.validateUnique(
          store.supported_locales.map((locale) => locale.locale_code),
          "locale"
        )
      }
    }
  }

  private static validateUnique = (items: string[], fieldName: string) => {
    const duplicates = getDuplicates(items)

    if (duplicates.length) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Duplicate ${fieldName} codes: ${duplicates.join(", ")}`
      )
    }
  }

  private static validateUpdateRequest(stores: UpdateStoreInput[]) {
    StoreModuleService.validateCreateRequest(stores)
  }
}
