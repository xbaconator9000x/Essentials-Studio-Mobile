// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BattleData } from "../src/services/team";
import type { TrainerPokemon } from "../src/types/pbsEntityTypes";
vi.mock("../src/components/PbsEntityEditor/panels/pokemon/PokemonIconSprite", () => ({ PokemonIconSprite: () => null }));
import { TeamBuilder } from "../src/components/Trainers/TeamBuilder";

const data = {
  pokemon: ["LEAF", "BIRD"].map((id) => ({ id, name: id === "LEAF" ? "Leaf" : "Bird", type1: "GRASS", abilities: ["ONE"], forms: [], tutorMoves: [], eggMoves: [], moves: [{ level: 1, move: "CUT" }, { level: 5, move: "DIG" }] })),
  moves: [["CUT", "Cut"], ["DIG", "Dig"], ["FLY", "Fly"]].map(([id, name]) => ({ id, name, type: "GRASS", power: 50, category: "Physical" })),
  abilities: [], items: [], types: [],
} as unknown as BattleData;
let team: TrainerPokemon[] = [];
function Host({ first }: { first: TrainerPokemon[] }) {
  const [now, setNow] = useState(first);
  return <TeamBuilder projectPath="/p" data={data} team={now} baseMoney={20} onChange={(next) => { team = next; setNow(next); }} />;
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
afterEach(cleanup);

describe("the team builder", () => {
  it("adds a Pokémon, and keeps its other usual moves when one is changed", () => {
    render(<Host first={[]} />);
    press("Add Pokémon");
    fireEvent.click(screen.getByRole("button", { name: "Leaf" }));
    expect(team).toEqual([expect.objectContaining({ species: "LEAF", level: 5, moves: [] })]);
    screen.getByText("Winning pays $100.");
    press("Move 1: Cut");
    fireEvent.click(screen.getByRole("button", { name: /^Fly .*Can’t learn it/ }));
    expect(team[0].moves).toEqual(["FLY", "DIG"]);
    press("Use its usual moves");
    expect(team[0].moves).toEqual([]);
  });

  it("changes order, copies and removes without touching the others", () => {
    const leaf = { species: "LEAF", level: 5, moves: ["CUT"], nature: "BOLD", evs: { hp: 1, atk: 2, def: 3, spa: 4, spd: 5, spe: 6 } }, bird = { species: "BIRD", level: 9, moves: [] };
    render(<Host first={[leaf, bird]} />);
    press("Send out later");
    expect(team).toEqual([bird, leaf]);
    press("Copy");
    expect(team).toEqual([bird, leaf, leaf]);
    press("Remove");
    press("One level higher");
    expect(team).toEqual([bird, { ...leaf, level: 6 }]);
  });

  it("starts moves and ability afresh for another species", () => {
    render(<Host first={[{ species: "LEAF", level: 5, moves: ["CUT"], ability: "ONE", heldItem: "GEM" }]} />);
    fireEvent.click(document.querySelector(".team-species")!);
    fireEvent.click(screen.getByRole("button", { name: "Bird" }));
    expect(team[0]).toEqual({ species: "BIRD", level: 5, moves: [], heldItem: "GEM" });
  });
});
