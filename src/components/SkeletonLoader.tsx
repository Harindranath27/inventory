import React from "react";

interface ShimmerProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  key?: React.Key;
  style?: React.CSSProperties;
}

// Individual generic shimmer placeholder
export function Shimmer({ className = "h-4 w-full rounded", ...props }: ShimmerProps) {
  return (
    <div 
      className={`relative overflow-hidden bg-neutral-900/60 rounded border border-neutral-800/20 ${className}`}
      {...props}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-[#D4AF37]/5 to-transparent" />
    </div>
  );
}

// Full Dashboard Shell Skeleton Loader
export function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-fade-in p-1">
      {/* Upper header skeleton */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-neutral-900/50 pb-5">
        <div className="space-y-2 w-72">
          <Shimmer className="h-6 w-48" />
          <Shimmer className="h-3.5 w-64 font-mono" />
        </div>
        <div className="flex gap-2">
          <Shimmer className="h-10 w-28 rounded-lg" />
          <Shimmer className="h-10 w-36 rounded-lg" />
        </div>
      </div>

      {/* Grid of 4 KPI Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-[#161616] p-5 rounded-xl border border-neutral-800/40 space-y-4">
            <Shimmer className="h-3 w-20 font-mono" />
            <div className="flex justify-between items-baseline">
              <Shimmer className="h-8 w-24" />
              <Shimmer className="h-4 w-12" />
            </div>
            <Shimmer className="h-2.5 w-full font-mono mt-3" />
          </div>
        ))}
      </div>

      {/* Primary column bodies */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Circle Health Score Widget */}
        <div className="lg:col-span-1 bg-[#161616] border border-neutral-800/40 rounded-xl p-6 space-y-6">
          <div className="flex items-center space-x-2 border-b border-neutral-900 pb-3">
            <Shimmer className="h-4 w-4 rounded-full" />
            <Shimmer className="h-4 w-28 font-mono" />
          </div>
          
          <div className="flex justify-center py-4">
            <div className="h-32 w-32 rounded-full border-4 border-neutral-900 flex items-center justify-center">
              <div className="h-24 w-24 rounded-full bg-neutral-900/40 flex flex-col items-center justify-center">
                <Shimmer className="h-6 w-12" />
                <Shimmer className="h-2.5 w-8 mt-2" />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="flex justify-between items-center p-2 rounded bg-neutral-950/40 border border-neutral-900">
                <Shimmer className="h-3 w-28" />
                <Shimmer className="h-3.5 w-12" />
              </div>
            ))}
          </div>
        </div>

        {/* Action log feed table */}
        <div className="lg:col-span-2 bg-[#161616] border border-neutral-800/40 rounded-xl p-6 space-y-4">
          <div className="flex justify-between items-center border-b border-neutral-900 pb-3">
            <div className="flex items-center space-x-2">
              <Shimmer className="h-4 w-4 rounded-full" />
              <Shimmer className="h-4 w-44 font-mono" />
            </div>
            <Shimmer className="h-4.5 w-24 rounded" />
          </div>

          <div className="space-y-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="p-3.5 rounded-lg border border-neutral-900 bg-neutral-950/20 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <Shimmer className="h-6 w-6 rounded-md" />
                  <div className="space-y-2">
                    <Shimmer className="h-3 w-40" />
                    <Shimmer className="h-2.5 w-20 font-mono" />
                  </div>
                </div>
                <Shimmer className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Table Skeleton Loader (Products, Logs, Suppliers)
export function TableSkeleton() {
  return (
    <div className="space-y-6 p-1">
      <div className="flex justify-between items-center border-b border-neutral-900/50 pb-5">
        <div className="space-y-2 w-64">
          <Shimmer className="h-6 w-36" />
          <Shimmer className="h-3.5 w-48 font-mono" />
        </div>
        <Shimmer className="h-10 w-32 rounded-lg" />
      </div>

      {/* Filter and search bar */}
      <div className="p-4 bg-[#161616] rounded-xl border border-neutral-800/30 flex gap-4">
        <Shimmer className="h-9 w-full rounded" />
        <Shimmer className="h-9 w-32 rounded" />
        <Shimmer className="h-9 w-32 rounded" />
      </div>

      {/* Simulated table skeleton rows */}
      <div className="bg-[#161616] rounded-xl border border-neutral-800/40 overflow-hidden">
        <div className="border-b border-neutral-900 p-4 bg-neutral-950/40 grid grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Shimmer key={i} className="h-3 w-16 font-mono" />
          ))}
        </div>
        
        <div className="divide-y divide-neutral-900">
          {[1, 2, 3, 4, 5, 6, 7].map((row) => (
            <div key={row} className="p-4 grid grid-cols-6 gap-4 items-center">
              <div className="col-span-1 flex items-center gap-2">
                <Shimmer className="h-8 w-8 rounded-lg" />
                <Shimmer className="h-3 w-20" />
              </div>
              <Shimmer className="h-3 w-12" />
              <Shimmer className="h-3 w-16" />
              <Shimmer className="h-3.5 w-24" />
              <Shimmer className="h-3.5 w-14" />
              <div className="flex gap-1.5 justify-end">
                <Shimmer className="h-7 w-12 rounded" />
                <Shimmer className="h-7 w-7 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Business Intelligence Reports Skeleton Loader
export function BIReportSkeleton() {
  return (
    <div className="space-y-8 p-1">
      <div className="flex justify-between items-center border-b border-neutral-900/50 pb-5">
        <div className="space-y-2">
          <Shimmer className="h-6 w-44 animate-pulse" />
          <Shimmer className="h-3.5 w-60" />
        </div>
        <Shimmer className="h-10 w-28 rounded-lg" />
      </div>

      {/* Main charting grid layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-[#161616] border border-neutral-800/40 p-6 rounded-xl space-y-4">
          <Shimmer className="h-4 w-36" />
          <div className="h-64 bg-neutral-900/40 rounded-lg flex items-end justify-between p-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((v) => (
              <Shimmer key={v} className="w-8 rounded-t" style={{ height: `${20 + v * 9}%` }} />
            ))}
          </div>
        </div>

        <div className="bg-[#161616] border border-neutral-800/40 p-6 rounded-xl space-y-4">
          <Shimmer className="h-4 w-40" />
          <div className="h-64 bg-neutral-900/40 rounded-lg flex items-center justify-center">
            <div className="h-40 w-40 rounded-full border-8 border-neutral-800 relative flex items-center justify-center">
              <Shimmer className="h-12 w-12 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
