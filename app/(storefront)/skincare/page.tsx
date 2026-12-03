import CategoryListingPage, {
  listingMetadata,
} from "@/features/products/components/product-listing";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateMetadata({ searchParams }: Props) {
  return listingMetadata({ basePath: "/skincare", category: "skincare", searchParams });
}

export default async function Page({ searchParams }: Props) {
  return (
    <CategoryListingPage
      params={Promise.resolve({ category: "skincare" })}
      searchParams={searchParams}
    />
  );
}
