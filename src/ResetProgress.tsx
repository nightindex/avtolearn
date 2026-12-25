import { useId, useRef } from 'react'
import { Ellipsis, RotateCcw, Trash2 } from 'lucide-react'
import { Dropdown } from './Dropdown'
import { quantity, type Text } from './i18n'

type Props = {
  t: Text
  scope: 'tickets' | 'mistakes'
  count: number
  confirm: () => void
}

export function ResetProgress({ t, scope, count, confirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const tickets = scope === 'tickets'
  const Icon = tickets ? RotateCcw : Trash2
  const action = t(tickets ? 'resetTickets' : 'clearMistakes')
  const trigger = (close?: () => void) => (
    <button
      className="resetProgress"
      aria-haspopup="dialog"
      onClick={() => {
        close?.()
        dialog.current?.showModal()
      }}
    >
      <Icon size={16} aria-hidden="true" />
      {action}
    </button>
  )
  return (
    <>
      {tickets ? (
        <Dropdown kind="ticketMore" label={t('ticketActions')} trigger={<Ellipsis />}>
          {trigger}
        </Dropdown>
      ) : (
        trigger()
      )}
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
      >
        <div className="dialog">
          <h2 id={title}>{t(tickets ? 'resetTicketsTitle' : 'clearMistakesTitle')}</h2>
          <p>{quantity(count, t, tickets)}</p>
          <p>{t(tickets ? 'resetTicketsInfo' : 'clearMistakesInfo')}</p>
          <div className="actions">
            <button className="soft" onClick={() => dialog.current?.close()}>
              {t('cancel')}
            </button>
            <button
              className="primary confirmReset"
              onClick={() => {
                dialog.current?.close()
                confirm()
              }}
            >
              {action}
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
