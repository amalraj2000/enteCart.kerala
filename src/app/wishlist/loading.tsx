import { Sk, SkPage, ProductGridSkeleton } from "@/components/Skeleton";
export default function Loading() { return <SkPage><Sk className="mb-4 h-7 w-40" /><ProductGridSkeleton n={4} /></SkPage>; }
