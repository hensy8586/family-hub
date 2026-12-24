import { saved, type Patch } from '../../../contracts/groceries'
import type { Session } from '../../../contracts/session'
import { send } from '../../app/private'

export interface Intent {
  resource: 'lists' | 'items'
  id?: string
  version?: number
  fields?: Patch
}
export async function save(session: Session, intent: Intent, key: string) {
  const { resource, id, version, fields } = intent
  const response = await send(
    'groceries/' + resource + (id ? '/' + id : ''),
    {
      method: !id ? 'POST' : fields ? 'PATCH' : 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        ...(version ? { 'If-Match': `"${version}"` } : {}),
      },
      body: JSON.stringify(fields),
    },
    session,
  )
  return saved.parse(await response.json())
}
