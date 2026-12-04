import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { WarehouseOption } from "../types";

export function useWarehouses() {
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);

  useEffect(() => {
    void api<WarehouseOption[]>("/machines/warehouses")
      .then(setWarehouses)
      .catch(() => setWarehouses([]));
  }, []);

  return warehouses;
}
