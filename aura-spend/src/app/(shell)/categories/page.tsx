import { CategoryManagerView } from "@/components/categories/CategoryManagerView";
import { ClientOnly } from "@/components/common/ClientOnly";

/**
 * Screen 7 — Category Manager (S04-T02). ClientOnly guards the IndexedDB /
 * Date usage inside the view (I06); the prerender pass ships the shell only.
 */
export default function CategoriesPage() {
  return (
    <div className="p-container-margin">
      <ClientOnly>
        <CategoryManagerView />
      </ClientOnly>
    </div>
  );
}
