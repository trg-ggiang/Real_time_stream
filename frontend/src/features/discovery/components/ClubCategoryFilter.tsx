import { useClubCategories } from "../hooks/use-public-query";

export function ClubCategoryFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (category: string) => void;
}) {
  const categories = useClubCategories();
  return (
    <div className="dc-category-filter">
      <div className="club-topics" role="group" aria-label="Loại CLB">
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange("")}
        >
          Tất cả
        </button>
        {categories.data?.map(({ category_id, name }) => (
          <button
            type="button"
            key={category_id}
            aria-pressed={value === category_id}
            onClick={() => onChange(category_id)}
          >
            {name}
          </button>
        ))}
      </div>
      {categories.error && (
        <button type="button" onClick={categories.retry}>
          Tải lại loại CLB
        </button>
      )}
    </div>
  );
}
