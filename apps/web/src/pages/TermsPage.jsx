import { useNavigate } from 'react-router-dom'
import './LegalPage.css'

export default function TermsPage() {
  const navigate = useNavigate()

  return (
    <div className="legal-page">
      <div className="legal-head">
        <button className="legal-back" onClick={() => navigate(-1)}>← Back</button>
        <h1>Terms of Service</h1>
        <p className="legal-updated">Last updated: December 2026</p>
      </div>

      <div className="legal-body">
        <section>
          <h2>Using WhatsOn?</h2>
          <p>
            WhatsOn? helps you find live events at venues in South London. You may
            browse without an account. An account is needed to save events, mark
            yourself as going, or list a venue.
          </p>
        </section>

        <section>
          <h2>Event listings</h2>
          <p>
            Events are published by the venues themselves. We do not verify them.
            Times, prices and whether an event is running can change at short
            notice, so check with the venue before setting out. We are not
            responsible for an event that is cancelled, moved, or different from
            its listing.
          </p>
        </section>

        <section>
          <h2>If you list a venue</h2>
          <ul>
            <li>You confirm you are authorised to represent that venue</li>
            <li>Your listings must be accurate and kept up to date</li>
            <li>You are responsible for anyone you invite to help manage it</li>
            <li>Do not upload images you do not have the right to use</li>
          </ul>
          <p>
            We may remove listings that are inaccurate, misleading or offensive.
          </p>
        </section>

        <section>
          <h2>Venue listings</h2>
          <p>
            Listing a venue on WhatsOn? is free while we launch. If we
            introduce a charge, we will give every venue at least three months'
            notice by email first, and nothing will be charged without your
            agreement. Every venue is checked by the WhatsOn? team before it
            appears publicly — we may phone the venue to confirm you can list it
            — and we can decline or remove a listing that isn't genuine.
          </p>
        </section>

        <section>
          <h2>Acceptable use</h2>
          <p>
            Do not misuse the service: no false listings, no attempting to access
            other people's accounts or venues, no automated scraping.
          </p>
          <p>
            There is no tolerance for objectionable or abusive content: nothing
            hateful, harassing, sexually explicit, violent, illegal, or that
            promotes discrimination. Venues that post it will have their
            listings removed and their accounts closed.
          </p>
        </section>

        <section>
          <h2>Reporting and hiding</h2>
          <p>
            Every event and venue page has a <strong>Report</strong> option. We
            review every report and act on it within 24 hours, removing
            content that breaks these Terms. You can also tap <strong>Hide
            this venue</strong> to stop seeing a venue's events; you can undo
            this in Account settings. You can also email us at{' '}
            <a href="mailto:hello@whatsonapp.uk">hello@whatsonapp.uk</a>.
          </p>
        </section>

        <section>
          <h2>Liability</h2>
          <p>
            WhatsOn? is provided as-is. We do not guarantee it will be available
            without interruption or that listings are accurate. Nothing here
            limits liability that cannot be limited by law.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            Questions about these terms:{' '}
            <a href="mailto:hello@whatsonapp.uk">hello@whatsonapp.uk</a>
          </p>
        </section>
      </div>
    </div>
  )
}
