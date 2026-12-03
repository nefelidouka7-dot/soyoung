import CategoryListingPage, {
  listingMetadata,
} from "@/features/products/components/product-listing";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata({ searchParams }: Props) {
  return listingMetadata({ basePath: "/body", category: "body", searchParams });
}

export default async function Page({ searchParams }: Props) {
  return (
    <CategoryListingPage
      params={Promise.resolve({ category: "body" })}
      searchParams={searchParams}
    />
  );
}
