"use client";

import { GlassButton } from "@/components/common/GlassButton";
import { GlassCard } from "@/components/common/GlassCard";
import { HairlineDivider } from "@/components/common/HairlineDivider";
import { Plus } from "lucide-react";

/**
 * S01-T03 visual fixture (kept permanently): every common primitive in one
 * place — the scan target for accessibility audits and material reviews.
 */
export default function PrimitivesFixture() {
  return (
    <main
      data-testid="dev-primitives"
      className="min-h-screen p-container-margin pb-24"
    >
      <h1 className="text-headline text-text-primary">Primitives Fixture</h1>

      <section aria-label="Glass cards" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">Glass cards</h2>
        <GlassCard data-testid="glass-card-root" className="mt-stack-gap p-card-padding">
          <p className="text-title">Root-level glass</p>
          <HairlineDivider className="my-stack-gap" />
          <p className="text-body text-text-secondary">
            One backdrop layer; GPU-isolated; specular rim.
          </p>
        </GlassCard>
      </section>

      <section aria-label="Buttons" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">Buttons</h2>
        <div className="mt-stack-gap flex flex-wrap gap-3">
          <GlassButton variant="solid">Solid primary</GlassButton>
          <GlassButton variant="glass">Glass secondary</GlassButton>
          <GlassButton variant="glass" aria-label="Add entry">
            <Plus size={20} strokeWidth={1.5} aria-hidden="true" />
          </GlassButton>
        </div>
      </section>

      <section aria-label="Dividers" className="mt-section-margin">
        <h2 className="text-label uppercase text-text-secondary">Dividers</h2>
        <div className="mt-stack-gap w-full max-w-sm rounded-card bg-card p-card-padding">
          <span className="text-body">Grouped row one</span>
          <HairlineDivider />
          <span className="text-body">Grouped row two</span>
          <HairlineDivider inset />
          <span className="text-body">Grouped row three</span>
        </div>
      </section>
    </main>
  );
}
