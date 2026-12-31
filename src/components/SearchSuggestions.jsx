export default function SearchSuggestions({ label, options, onSelect }) {
  if (!options.length) {
    return (
      <p className="search-suggestions-empty" role="status">
        No {label.toLowerCase()} match your search.
      </p>
    )
  }

  return (
    <ul className="search-suggestions" aria-label={`${label} suggestions`}>
      {options.map((option) => (
        <li key={option.id}>
          <button onClick={() => onSelect(option)} type="button">
            {option.name}{option.code ? ` (${option.code})` : ''}
          </button>
        </li>
      ))}
    </ul>
  )
}
