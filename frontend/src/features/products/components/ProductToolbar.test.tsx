import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProductToolbar } from "./ProductToolbar";

describe("ProductToolbar", () => {
	it("accepts search input and reports API errors", async () => {
		const user = userEvent.setup();
		const onSearchChange = vi.fn();

		render(
			<ProductToolbar
				search=""
				feedback="Unable to load products. Please check the API connection."
				onSearchChange={onSearchChange}
			/>,
		);

		await user.type(
			screen.getByRole("textbox", { name: "Search products" }),
			"keyboard",
		);

		expect(onSearchChange).toHaveBeenCalled();
		expect(screen.getByRole("status")).toHaveTextContent(
			"Unable to load products",
		);
	});
});
