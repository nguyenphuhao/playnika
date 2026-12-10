// Trang ủng hộ ở playnika.com/ung-ho (dành cho phụ huynh, chỉ có link từ landing page, không hiện trong màn chơi).
// Nhẹ nhàng: không popup, không đếm ngược, không mục tiêu số tiền; nói rõ không ủng hộ bé vẫn chơi bình thường.

import { useState, type MouseEvent } from 'react'
import { Wordmark } from '../components/Logo'
import { LanguageToggle } from '../components/LanguageToggle'
import { useLanguage } from '../i18n/useLanguage'
import './landing.css'
import './donate.css'

/** Thông tin quỹ MoMo, khớp với nội dung mã QR (public/assets/donate/momo-qr.png). */
const FUND = { owner: 'NGUYEN PHU HAO', bank: 'MoMo', account: 'PSG2633918200000025' }
const QR_SRC = '/assets/donate/momo-qr.png'

const YEAR = new Date().getFullYear()

export function Donate({ onHome }: { onHome: () => void }) {
  const { t } = useLanguage()
  const d = t.donate
  const [copied, setCopied] = useState(false)

  const home = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    onHome()
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(FUND.account)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Trình duyệt không cho chép: số tài khoản vẫn chọn và chép tay được.
    }
  }

  return (
    <div className="ld">
      <header className="ld-nav">
        <a href="/" className="ld-brand" aria-label="Playnika" onClick={home}>
          <Wordmark />
        </a>
        <div className="ld-nav-actions">
          <LanguageToggle />
        </div>
      </header>

      <main className="dn">
        <section className="dn-copy">
          <h1>{d.heading}</h1>
          {d.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="dn-free">{d.free}</p>
          <h2>{d.howTitle}</h2>
          <ol className="dn-steps">
            {d.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p>{d.phoneTip}</p>
          <p className="dn-thanks">{d.thanks}</p>
        </section>

        <section className="pn-card dn-card">
          <img className="dn-qr" src={QR_SRC} alt={d.qrAlt} width={384} height={444} />
          <dl className="dn-info">
            <div>
              <dt>{d.owner}</dt>
              <dd>{FUND.owner}</dd>
            </div>
            <div>
              <dt>{d.bank}</dt>
              <dd>{FUND.bank}</dd>
            </div>
            <div className="dn-account-row">
              <dt>{d.account}</dt>
              <dd className="dn-account">
                <span>{FUND.account}</span>
                <button type="button" className="pn-btn pn-btn-secondary dn-copy-btn" onClick={copy}>
                  {copied ? d.copied : d.copy}
                </button>
              </dd>
            </div>
          </dl>
          <a className="pn-btn pn-btn-primary dn-save" href={QR_SRC} download="playnika-momo-qr.png">
            {d.save}
          </a>
        </section>
      </main>

      <footer className="ld-footer">
        <Wordmark />
        <a href="/" onClick={home}>
          {d.backHome}
        </a>
        <span>© {YEAR} Playnika · playnika.com</span>
      </footer>
    </div>
  )
}
