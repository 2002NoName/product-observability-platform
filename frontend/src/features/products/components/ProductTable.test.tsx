import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductTable } from "./ProductTable";

describe("ProductTable", () => {
	it("renders product rows", () => {
		render(
			<ProductTable
				products={[
					{
						id: "1",
						name: "Test keyboard",
						category: "Hardware",
						price: 49.99,
						stock: 12,
					},
				]}
				onEdit={() => undefined}
				onDelete={() => undefined}
			/>,
		);

		expect(screen.getByText("Test keyboard")).toBeInTheDocument();
		expect(screen.getByText("$49.99")).toBeInTheDocument();
		expect(screen.getByLabelText("Edit Test keyboard")).toBeInTheDocument();
	});

	it("renders the empty state", () => {
		render(
			<ProductTable
				products={[]}
				onEdit={() => undefined}
				onDelete={() => undefined}
			/>,
		);

		expect(screen.getByText("No products found.")).toBeInTheDocument();
	});
});
