/**
 * The comments of a post, as part of its page (story #256).
 *
 * Source: content/comments/<slug>.json and data/characters.json. A reader sees
 * the comments without JavaScript, and the browser asks no other host for them.
 */
import { escapeHtml } from './html.mjs'

/** From pages/blog/<slug>.html to the site root. */
const TO_ROOT = '../../'
const escape = escapeHtml

/** A blank line in the text starts a new paragraph. */
const paragraphs = (text, indent) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)
  .map((part) => `${indent}<p>${escape(part).replace(/\n/g, '<br>')}</p>`).join('\n')

function renderComment(comment, characters, indent, isReply) {
  const character = Object.hasOwn(characters, comment.author) ? characters[comment.author] : null
  if (!character) throw new Error(`unknown character "${comment.author}"`)
  const role = comment.role ?? character.role
  const likes = (comment.likes ?? []).length
    ? `\n${indent}        <div class="comment-likes">${escape(comment.likes.join(', '))} liked this</div>`
    : ''
  return `${indent}<div class="comment${isReply ? ' comment-reply' : ''}">
${indent}    <div class="comment-avatar"><img src="${TO_ROOT}${escape(character.avatar)}" alt="" width="40" height="40" loading="lazy"></div>
${indent}    <div class="comment-body">
${indent}        <div class="comment-header"><strong class="comment-author">${escape(character.name)}</strong> <span class="comment-role">${escape(role)}</span></div>
${paragraphs(comment.text, `${indent}        `)}${likes}
${indent}    </div>
${indent}</div>`
}

/** The block of one post; empty when the post has no comments. */
export function renderSection(comments, characters, indent = '') {
  if (!comments?.length) return ''
  const inner = `${indent}        `
  const items = comments.flatMap((comment) => [
    renderComment(comment, characters, inner, false),
    ...(comment.replies ?? []).map((reply) => renderComment(reply, characters, inner, true)),
  ])
  return `${indent}<section class="comments-section" id="linkedwild-comments">
${indent}    <h2>LinkedWild</h2>
${indent}    <div class="comments-list" id="character-comments">
${items.join('\n')}
${indent}    </div>
${indent}</section>`
}
