import CategoryListingPage, {
  listingMetadata,
} from "@/features/products/components/product-listing";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata({ searchParams }: Props) {
  return listingMetadata({ basePath: "/makeup", category: "makeup", searchParams });
}

export default async function Page({ searchParams }: Props) {
  return (
    <CategoryListingPage
      params={Promise.resolve({ category: "makeup" })}
      searchParams={searchParams}
    />
  );
}
