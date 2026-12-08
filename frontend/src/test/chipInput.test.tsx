import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ChipInput } from "../components/ChipInput";

function Harness({ onValues }: { onValues: (v: string[]) => void }) {
  const [values, setValues] = useState<string[]>([]);
  return (
    <ChipInput
      label="Skills"
      values={values}
      onChange={(v) => {
        setValues(v);
        onValues(v);
      }}
      source={{ options: [] }}
      allowFree
    />
  );
}

describe("ChipInput", () => {
  it("splits a comma list on Enter even when no ',' key was pressed (phone keyboards, autofill)", () => {
    let latest: string[] = [];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Harness onValues={(v) => (latest = v)} />
      </QueryClientProvider>,
    );
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "jira, excel; git" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(latest).toEqual(["jira", "excel", "git"]);
  });
});
