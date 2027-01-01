import type { HttpTypes } from "@medusajs/types"
import { Button, Input, toast } from "@medusajs/ui"
import { EditorContent, useEditor, type Editor } from "@tiptap/react"
import { useEffect, useState, type ReactNode } from "react"
import { MEDUSA_STOREFRONT_URL } from "../../lib/storefront"
import { EditorialField, EditorialImage, MediaField } from "../storefront-pages/editorial-fields"
import { blogExtensions, blogImage, blogUrl } from "./editor-document"

const prose = "break-words text-base leading-8 [&_p]:my-2 [&_h2]:mt-5 [&_h2]:text-2xl [&_h3]:mt-4 [&_h3]:text-xl [&_h4]:mt-3 [&_h4]:text-lg [&_:is(h2,h3,h4)]:font-semibold [&_a]:text-ui-fg-interactive [&_a]:underline [&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)]:ps-6 [&_blockquote]:border-s-2 [&_blockquote]:ps-4 [&_img]:my-4 [&_img]:max-w-full [&_.ProseMirror-selectednode]:outline"

export function ClassicEditor({ body, disabled, onEdit }: {
  body?: HttpTypes.BlogDocument
  disabled: boolean
  onEdit: (editor: Editor) => void
}) {
  const [panel, setPanel] = useState<"link" | "image">()
  const [url, setUrl] = useState("")
  const [alt, setAlt] = useState("")
  const editor = useEditor({
    extensions: blogExtensions,
    content: body,
    editable: !disabled,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => onEdit(editor),
    editorProps: {
      attributes: {
        dir: "rtl", role: "textbox", "aria-label": "متن نوشته", "aria-multiline": "true",
        class: "min-h-72 px-4 py-2 focus-visible:outline-ui-border-interactive",
      },
      handleKeyDown: (_, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          openPanel("link")
          return true
        }
        return false
      },
    },
  })
  useEffect(() => {
    editor?.setEditable(!disabled, false)
  }, [editor, disabled])

  function openPanel(kind: "link" | "image") {
    if (!editor || disabled) return
    const attrs = editor.getAttributes(kind)
    setUrl(attrs.href ?? attrs.src ?? "")
    setAlt(attrs.alt ?? "")
    setPanel(kind)
  }

  if (!editor) return null
  const apply = () => {
    const href = url.trim()
    const chain = editor.chain().focus()
    if (panel === "image") {
      if (!blogImage(href) || !alt.trim() || alt.trim().length > 300) {
        toast.error("نشانی معتبر تصویر و متن جایگزین تا ۳۰۰ نویسه لازم است.")
        return
      }
      chain.setImage({ src: href, alt: alt.trim() }).run()
    } else {
      if (!blogUrl(href)) {
        toast.error("پیوند باید با / یا https:// شروع شود.")
        return
      }
      if (editor.state.selection.empty && !editor.isActive("link")) {
        chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run()
      } else {
        chain.extendMarkRange("link").setLink({ href }).run()
      }
    }
    setPanel(undefined)
  }

  const tools = [
    { title: "بند", active: editor.isActive("paragraph"), run: () => editor.chain().focus().setParagraph().run() },
    ...([2, 3, 4] as const).map((level) => ({
      title: `تیتر ${level.toLocaleString("fa")}`,
      active: editor.isActive("heading", { level }),
      run: () => editor.chain().focus().toggleHeading({ level }).run(),
    })),
    { title: "پررنگ", active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { title: "مورب", active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { title: "پیوند", active: editor.isActive("link"), run: () => openPanel("link") },
    { title: "فهرست ساده", active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
    { title: "فهرست شماره‌دار", active: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
    { title: "نقل‌قول", active: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
    { title: "تصویر", run: () => openPanel("image") },
    { title: "بازگردانی", run: () => editor.chain().focus().undo().run() },
    { title: "تکرار", run: () => editor.chain().focus().redo().run() },
  ]
  return (
    <div className="border-ui-border-base min-w-0 rounded-lg border">
      <div role="toolbar" aria-label="قالب‌بندی نوشته" className="bg-ui-bg-subtle flex flex-wrap gap-1 rounded-t-lg border-b p-2"
        onKeyDown={(event) => {
          const buttons = Array.from(event.currentTarget.querySelectorAll("button"))
          const index = buttons.indexOf(event.target as HTMLButtonElement)
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            buttons[(index + (event.key === "ArrowLeft" ? 1 : -1) + buttons.length) % buttons.length].focus()
          }
        }}>
        {tools.map(({ title, active, run }, index) => (
          <Button key={title} type="button" size="small" variant={active ? "secondary" : "transparent"}
            aria-pressed={active} tabIndex={index ? -1 : 0} onClick={run}>{title}</Button>
        ))}
      </div>
      {panel && (
        <div className="flex flex-col gap-3 border-b p-3" onKeyDown={(event) => {
          if (event.key === "Escape") {
            setPanel(undefined)
            editor.commands.focus()
          }
        }}>
          {panel === "link" ? (
            <Input autoFocus dir="ltr" aria-label="نشانی پیوند" placeholder="https://" value={url}
              onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") apply() }} />
          ) : (
            <>
              <MediaField label="تصویر داخل متن" value={url} alt={alt} onChange={(value, description) => {
                setUrl(value)
                if (description) setAlt(description)
              }} />
              <EditorialField label="متن جایگزین تصویر (الزامی)" value={alt} onChange={setAlt} />
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="small" onClick={apply}>{panel === "link" ? "ثبت پیوند" : "درج تصویر"}</Button>
            {panel === "link" && editor.isActive("link") && <Button type="button" size="small" variant="secondary" onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run()
              setPanel(undefined)
            }}>حذف پیوند</Button>}
            <Button type="button" size="small" variant="transparent" onClick={() => { setPanel(undefined); editor.commands.focus() }}>انصراف</Button>
          </div>
        </div>
      )}
      <EditorContent editor={editor} className={prose} />
    </div>
  )
}

function renderNode({ type, attrs, content, marks, text }: HttpTypes.BlogNode, key: number): ReactNode {
  const children = content?.map(renderNode)
  switch (type) {
    case "text": {
      let value: ReactNode = text
      for (const mark of marks ?? []) {
        const href = mark.attrs?.href
        if (mark.type === "bold") value = <strong>{value}</strong>
        if (mark.type === "italic") value = <em>{value}</em>
        if (mark.type === "link" && href && blogUrl(href)) {
          const base = new URL(MEDUSA_STOREFRONT_URL, window.location.origin)
          value = <a href={new URL(href, base).href} target="_blank" rel="noopener noreferrer">{value}</a>
        }
      }
      return <span key={key}>{value}</span>
    }
    case "image": return attrs?.src && blogImage(attrs.src) ? <EditorialImage key={key} src={attrs.src} alt={attrs.alt} /> : null
    case "hardBreak": return <br key={key} />
    case "paragraph": return <p key={key}>{children}</p>
    case "blockquote": return <blockquote key={key}>{children}</blockquote>
    case "bulletList": return <ul key={key}>{children}</ul>
    case "orderedList": return <ol key={key} start={attrs?.start}>{children}</ol>
    case "listItem": return <li key={key}>{children}</li>
    case "heading": {
      const Heading = attrs?.level === 4 ? "h4" : attrs?.level === 3 ? "h3" : "h2"
      return <Heading key={key}>{children}</Heading>
    }
  }
}

export function Article({ draft }: { draft: HttpTypes.BlogContent }) {
  return (
    <article dir="rtl" className={prose}>
      <h2>{draft.title}</h2>
      <p className="text-ui-fg-muted text-sm">{draft.author_name}</p>
      {blogImage(draft.cover_url) && <EditorialImage src={draft.cover_url} alt={draft.cover_alt} />}
      <p>{draft.excerpt}</p>
      {draft.body.content.map(renderNode)}
    </article>
  )
}
