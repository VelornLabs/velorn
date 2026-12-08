import { useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { formatBytes } from '../hooks/useWorkflowSetupFlow'
import { remoteInstallListText } from '../services/remoteModelList.mjs'

// Shown in place of the Download button while "ComfyUI on another computer" is
// switched on. Velorn cannot put files on that computer, so it says what is
// missing there, where each file belongs and where to get it. The person
// installs them over there, restarts ComfyUI there and checks again.
// `list` comes from the setup flow (useWorkflowSetupFlow, mode 'remote-list').
export default function RemoteModelList({ list, name = '', onCheckAgain, compact = false, children = null }) {
  const [copied, setCopied] = useState(false)
  const files = list?.files || []
  const nodes = list?.nodes || []
  const updates = list?.updates || []
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(remoteInstallListText(list, name))
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // The list stays on screen to copy by hand.
    }
  }
  const small = compact ? 'text-[10px] leading-4' : 'text-xs leading-5'
  const button = `inline-flex items-center gap-1.5 rounded-lg border border-sf-dark-600 font-semibold text-sf-text-secondary transition-colors hover:border-sf-dark-500 hover:text-sf-text-primary ${compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-2 text-xs'}`
  const link = 'inline-flex items-center gap-1 text-sf-accent underline'
  return (
    <section
      aria-label={name ? `What ${name} needs on the other computer` : 'What is missing on the other computer'}
      className={`rounded-lg border border-sf-accent/30 bg-sf-accent/5 text-sf-text-secondary ${compact ? 'p-2' : 'p-4'} ${small}`}
    >
      <h3 className={`font-semibold text-sf-text-primary ${compact ? 'text-[11px]' : 'text-sm'}`}>
        {name ? `${name} isn't on the other computer yet` : 'Something is missing on the other computer'}
      </h3>
      <p className="mt-1">
        ComfyUI runs on another computer, so Velorn can't download there. Put these on that computer, restart ComfyUI there, then check again.
      </p>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {files.map((file) => (
            <li key={`${file.folder}/${file.name}`} className="min-w-0">
              <span className="break-all font-semibold text-sf-text-primary">{file.name}</span>
              {file.sizeBytes ? <span className="text-sf-text-muted"> · {formatBytes(file.sizeBytes)}</span> : null}
              <br />
              <span className="text-sf-text-muted">Goes in </span><code className="break-all">{file.folder}</code>
              {file.url && <> · <a className={link} href={file.url} target="_blank" rel="noreferrer">Get the file<ExternalLink aria-hidden="true" className="h-3 w-3" /></a></>}
            </li>
          ))}
        </ul>
      )}
      {nodes.length > 0 && (
        <>
          <p className="mt-2 font-semibold text-sf-text-primary">Custom nodes (install with ComfyUI Manager)</p>
          <ul className="mt-1 space-y-1">
            {nodes.map((node) => (
              <li key={node.name} className="min-w-0">
                <span className="break-all">{node.name}</span>
                {node.url && <> · <a className={link} href={node.url} target="_blank" rel="noreferrer">Open its page<ExternalLink aria-hidden="true" className="h-3 w-3" /></a></>}
              </li>
            ))}
          </ul>
        </>
      )}
      {updates.length > 0 && <p className="mt-2">ComfyUI on that computer also needs an update to its latest version.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={copy}>
          {copied ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy the list'}
        </button>
        {onCheckAgain && <button type="button" className={button} onClick={onCheckAgain}>Check again</button>}
        {children}
      </div>
    </section>
  )
}
