import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { app } from "./app.js";
import { products } from "./lib/products.js";

beforeAll(() => {
	process.env.ENABLE_FAILURE_SIMULATION = "false";
});

describe("products API", () => {
	it("reports API health and the current catalog size", async () => {
		const response = await request(app).get("/health");

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			status: "ok",
			records: products.size,
		});
	});

	it("paginates and searches products", async () => {
		const response = await request(app).get(
			"/api/products?page=1&limit=20&search=Hardware",
		);

		expect(response.status).toBe(200);
		expect(response.body.data).toHaveLength(20);
		expect(response.body.meta).toMatchObject({
			page: 1,
			limit: 20,
			total: 5000,
			totalPages: 250,
		});
	});

	it("creates a product with valid data", async () => {
		const response = await request(app).post("/api/products").send({
			name: "Test keyboard",
			category: "Hardware",
			price: 49.99,
			stock: 12,
		});

		expect(response.status).toBe(201);
		expect(response.body.data).toMatchObject({
			name: "Test keyboard",
			category: "Hardware",
			price: 49.99,
			stock: 12,
		});
	});

	it("rejects invalid product data with Zod validation", async () => {
		const response = await request(app).post("/api/products").send({
			name: "",
			category: "",
			price: -1,
			stock: -1,
		});

		expect(response.status).toBe(400);
		expect(response.body.systemMessage).toBe("Invalid product payload");
	});

	it("updates and deletes a product", async () => {
		const created = await request(app).post("/api/products").send({
			name: "Temporary product",
			category: "Hardware",
			price: 25,
			stock: 5,
		});
		const id = created.body.data.id;

		const updated = await request(app).put(`/api/products/${id}`).send({
			name: "Updated product",
			category: "Software",
			price: 30,
			stock: 8,
		});
		expect(updated.status).toBe(200);
		expect(updated.body.data.name).toBe("Updated product");

		const removed = await request(app).delete(`/api/products/${id}`);
		expect(removed.status).toBe(204);

		const missing = await request(app).get(`/api/products/${id}`);
		expect(missing.status).toBe(404);
	});

	it("returns 404 for an unknown product", async () => {
		const response = await request(app).get("/api/products/not-a-product");

		expect(response.status).toBe(404);
		expect(response.body.systemMessage).toBe("Product not found");
	});
});
