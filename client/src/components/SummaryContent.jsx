function renderInline(text, keyPrefix) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return <span key={`${keyPrefix}-${index}`}>{part}</span>;
  });
}

export function SummaryContent({ text, emptyText = 'Summary pending vet approval.' }) {
  const value = String(text || '').trim();
  if (!value) return <p className="summary-empty">{emptyText}</p>;

  const blocks = [];
  let list = null;

  const flushList = () => {
    if (list?.length) blocks.push({ type: 'list', items: list });
    list = null;
  };

  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      if (!list) list = [];
      list.push(bullet[1]);
      continue;
    }

    flushList();
    const heading = line.match(/^#{1,3}\s+(.*)$/) || line.match(/^\*\*([^*]+):?\*\*:?$/);
    if (heading) {
      blocks.push({ type: 'heading', text: heading[1].replace(/:$/, '') });
    } else {
      blocks.push({ type: 'paragraph', text: line });
    }
  }
  flushList();

  return (
    <div className="summary-content">
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return <h4 key={index}>{renderInline(block.text, `h-${index}`)}</h4>;
        }
        if (block.type === 'list') {
          return (
            <ul key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, `li-${index}-${itemIndex}`)}</li>
              ))}
            </ul>
          );
        }
        return <p key={index}>{renderInline(block.text, `p-${index}`)}</p>;
      })}
    </div>
  );
}

export function SummaryPreview({ petName, reason, summary, medications = [], preventiveCare = [] }) {
  const confirmedCare = preventiveCare.filter((item) => item.confirmedByVet);
  return (
    <div className="summary-preview-card">
      <div className="summary-preview-head">
        <div>
          <div className="summary-preview-kicker">Owner preview</div>
          <strong>{petName || 'Pet'}&rsquo;s home-care summary</strong>
          {reason && <div className="muted">{reason}</div>}
        </div>
        <span className="badge">Draft</span>
      </div>
      <SummaryContent text={summary} emptyText="Generated summary yahan owner ko dikhne wali shakal mein nazar ayegi." />
      {(medications.length > 0 || confirmedCare.length > 0) && (
        <div className="timeline-detail-grid">
          {medications.length > 0 && (
            <div className="detail-box-meds">
              <strong>Medications</strong>
              <ul>
                {medications.map((medication, index) => (
                  <li key={index}>
                    <strong>{medication.name}</strong>
                    {medication.instructions ? ` — ${medication.instructions}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {confirmedCare.length > 0 && (
            <div className="detail-box-care">
              <strong>Preventive care</strong>
              <ul>
                {confirmedCare.map((item, index) => (
                  <li key={index}>
                    <strong>{item.itemName}</strong>
                    {item.nextDueDate
                      ? ` — Due ${new Date(item.nextDueDate).toLocaleDateString()}`
                      : ` — every ${item.intervalDays} days`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
