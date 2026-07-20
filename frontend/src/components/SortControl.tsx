import { ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/solid';

export type SortField = 'name' | 'size' | 'date';
export type SortDirection = 'asc' | 'desc';

interface SortControlProps {
  sortBy: SortField;
  sortOrder: SortDirection;
  onSortChange: (field: SortField, order: SortDirection) => void;
}

export default function SortControl({ sortBy, sortOrder, onSortChange }: SortControlProps) {
  const fields: { value: SortField; label: string }[] = [
    { value: 'name', label: 'Name' },
    { value: 'size', label: 'Size' },
    { value: 'date', label: 'Date' },
  ];

  function handleFieldChange(field: SortField) {
    if (field === sortBy) {
      onSortChange(field, sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(field, field === 'date' ? 'desc' : 'asc');
    }
  }

  return (
    <div className="flex items-center gap-1">
      <span className="text-sm text-gray-500 mr-1">Sort:</span>
      {fields.map((field) => (
        <button
          key={field.value}
          onClick={() => handleFieldChange(field.value)}
          className={`inline-flex items-center px-3 py-1.5 text-sm rounded-md transition-colors ${
            sortBy === field.value
              ? 'bg-indigo-100 text-indigo-700 font-medium'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
          aria-label={`Sort by ${field.label}`}
        >
          {field.label}
          {sortBy === field.value && (
            sortOrder === 'asc' ? (
              <ChevronUpIcon className="ml-1 h-4 w-4" />
            ) : (
              <ChevronDownIcon className="ml-1 h-4 w-4" />
            )
          )}
        </button>
      ))}
    </div>
  );
}
