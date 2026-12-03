import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import Modal from "../../components/Modal";
import ContentImage from "../../components/ContentImage";
import { useNotifications } from "../../context/NotificationContext";

const initialCategory = { name: "", bannerUrl: "", description: "", isActive: true, displayOrder: 0 };
const initialIngredient = { name: "", unit: "g", stockQty: 0, reorderThreshold: 0, costPerUnit: 0 };
const initialItem = { categoryId: "", name: "", description: "", imageUrl: "", price: 0, taxRate: 5, isActive: true, rewardPoints: 0, recipe: [] };
const priceFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function itemPayload(item) {
  return { ...item, imageUrl: item.imageUrl || null, recipe: item.recipe.filter((line) => line.ingredientId) };
}

export default function MenuOperations() {
  const { notify } = useNotifications();
  const [menuItems, setMenuItems] = useState([]);
  const [adminCategories, setAdminCategories] = useState([]);
  const [category, setCategory] = useState(initialCategory);
  const [ingredient, setIngredient] = useState(initialIngredient);
  const [item, setItem] = useState(initialItem);
  const [ingredients, setIngredients] = useState([]);
  const [editingItemId, setEditingItemId] = useState(null);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [editingIngredientId, setEditingIngredientId] = useState(null);
  const [restock, setRestock] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [updatingItems, setUpdatingItems] = useState(false);
  const itemEditor = useRef(null);
  const hiddenToggle = useRef(null);

  async function load() {
    try {
      const [catalogue, inventory, allCategories] = await Promise.all([apiRequest("/menu/items"), apiRequest("/menu/ingredients"), apiRequest("/menu/categories")]);
      setMenuItems(catalogue.items);
      setIngredients(inventory.ingredients);
      setAdminCategories(allCategories.categories);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function submit({ path, payload, onSuccess, success, method = "POST", refresh = true }) {
    setSaving(true);
    try {
      const result = await apiRequest(path, { method, body: JSON.stringify(payload) });
      onSuccess?.(result);
      notify(success);
      if (refresh) await load();
    } catch (error) {
      notify(error.message, { type: "error" });
    } finally {
      setSaving(false);
    }
  }

  function saveItem(event) {
    event.preventDefault();
    const name = item.name.trim();
    submit({
      path: editingItemId ? `/menu/items/${editingItemId}` : "/menu/items",
      payload: itemPayload({ ...item, price: Number(item.price), taxRate: Number(item.taxRate), rewardPoints: Number(item.rewardPoints) }),
      method: editingItemId ? "PATCH" : "POST",
      success: `${name} ${editingItemId ? "updated" : "added to the menu"}.`,
      refresh: false,
      onSuccess: ({ item: saved }) => {
        setMenuItems((items) => [...items.filter((entry) => entry._id !== saved._id), saved].sort((left, right) => left.name.localeCompare(right.name)));
        setItem(initialItem);
        setEditingItemId(null);
      }
    });
  }

  function saveCategory(event) {
    event.preventDefault();
    submit({
      path: editingCategoryId ? `/menu/categories/${editingCategoryId}` : "/menu/categories",
      payload: { ...category, bannerUrl: category.bannerUrl || null, displayOrder: Number(category.displayOrder) },
      method: editingCategoryId ? "PATCH" : "POST",
      success: editingCategoryId ? "Category updated." : "Category added.",
      onSuccess: () => { setCategory(initialCategory); setEditingCategoryId(null); }
    });
  }

  function saveIngredient(event) {
    event.preventDefault();
    submit({
      path: editingIngredientId ? `/menu/ingredients/${editingIngredientId}` : "/menu/ingredients",
      payload: { ...ingredient, stockQty: Number(ingredient.stockQty), reorderThreshold: Number(ingredient.reorderThreshold), costPerUnit: Number(ingredient.costPerUnit) },
      method: editingIngredientId ? "PATCH" : "POST",
      success: editingIngredientId ? "Ingredient updated." : "Ingredient added.",
      onSuccess: () => { setIngredient(initialIngredient); setEditingIngredientId(null); }
    });
  }

  function addRecipeLine() {
    setItem((current) => ({ ...current, recipe: [...current.recipe, { ingredientId: ingredients[0]?._id || "", qtyRequired: 0 }] }));
  }

  function updateRecipe(index, field, value) {
    setItem((current) => ({ ...current, recipe: current.recipe.map((line, lineIndex) => lineIndex === index ? { ...line, [field]: value } : line) }));
  }

  function removeRecipeLine(index) {
    setItem((current) => ({ ...current, recipe: current.recipe.filter((_, lineIndex) => lineIndex !== index) }));
  }

  function startEditing(menuItem) {
    setEditingItemId(menuItem._id);
    setItem({
      categoryId: typeof menuItem.categoryId === "object" ? menuItem.categoryId?._id : menuItem.categoryId,
      name: menuItem.name,
      description: menuItem.description || "",
      imageUrl: menuItem.imageUrl || "",
      price: menuItem.price,
      taxRate: menuItem.taxRate,
      isActive: menuItem.isActive !== false,
      rewardPoints: menuItem.rewardPoints || 0,
      recipe: menuItem.recipe || []
    });
    itemEditor.current?.focus();
  }

  async function changeVisibility(menuItem) {
    const isActive = menuItem.isActive === false;
    setUpdatingItems(true);
    try {
      const { item: updated } = await apiRequest(`/menu/items/${menuItem._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive })
      });
      setMenuItems((items) => items.map((entry) => entry._id === updated._id ? updated : entry));
      if (editingItemId === updated._id) {
        setItem((current) => ({ ...current, isActive: updated.isActive }));
      }
      const categoryIsHidden = adminCategories.find((entry) => entry._id === updated.categoryId)?.isActive === false;
      const text = !isActive ? `${updated.name} hidden.`
        : categoryIsHidden ? `${updated.name} enabled. Its category is still hidden from customers.`
        : `${updated.name} is back on the menu.`;
      notify(text);
      if (!isActive && !showHidden) requestAnimationFrame(() => hiddenToggle.current?.focus());
    } catch (error) {
      notify(error.message, { type: "error" });
    } finally {
      setUpdatingItems(false);
    }
  }

  function openItemDelete(event, menuItem) {
    event.currentTarget.focus();
    setPendingDelete(menuItem);
  }

  async function deleteItem() {
    setUpdatingItems(true);
    try {
      await apiRequest(`/menu/items/${pendingDelete._id}?permanent=true`, { method: "DELETE" });
      setMenuItems((items) => items.filter((entry) => entry._id !== pendingDelete._id));
      if (editingItemId === pendingDelete._id) {
        setEditingItemId(null);
        setItem(initialItem);
      }
      notify(`${pendingDelete.name} deleted from the menu.`);
      setPendingDelete(null);
      requestAnimationFrame(() => hiddenToggle.current?.focus());
    } catch (error) {
      notify(error.message, { type: "error" });
    } finally {
      setUpdatingItems(false);
    }
  }

  function editCategory(entry) {
    setEditingCategoryId(entry._id);
    setCategory({ name: entry.name, bannerUrl: entry.bannerUrl || "", description: entry.description || "", isActive: entry.isActive !== false, displayOrder: entry.displayOrder || 0 });
  }

  async function deleteCategory(entry) {
    if (!window.confirm(`Delete ${entry.name}? Categories with menu items are protected.`)) return;
    await submit({ path: `/menu/categories/${entry._id}`, method: "DELETE", success: `${entry.name} category deleted.` });
  }

  function editIngredient(entry) {
    setEditingIngredientId(entry._id);
    setIngredient({ name: entry.name, unit: entry.unit, stockQty: entry.stockQty, reorderThreshold: entry.reorderThreshold, costPerUnit: entry.costPerUnit });
  }

  function openRestock(entry) {
    setRestock({ ingredient: entry, quantity: 1, unitCost: entry.costPerUnit });
  }

  async function submitRestock(event) {
    event.preventDefault();
    await submit({
      path: `/menu/ingredients/${restock.ingredient._id}/restock`,
      payload: { quantity: Number(restock.quantity), unitCost: Number(restock.unitCost), expenseDate: new Date().toISOString() },
      success: `${restock.ingredient.name} restocked.`,
      onSuccess: () => setRestock(null)
    });
  }

  const lowStock = ingredients.filter((entry) => entry.stockQty <= entry.reorderThreshold);
  const hiddenCount = menuItems.filter((entry) => entry.isActive === false).length;
  const itemsByCategory = new Map(adminCategories.map((entry) => [entry._id, []]));
  const uncategorizedItems = [];
  for (const menuItem of menuItems) {
    (itemsByCategory.get(menuItem.categoryId) ?? uncategorizedItems).push(menuItem);
  }
  const menuActions = { showHidden, busy: saving || updatingItems, onEdit: startEditing, onVisibility: changeVisibility, onDelete: openItemDelete };

  return (
    <main className="operations-page menu-operations-page">
      <div className="page-heading-row"><div><h1>Menu & Inventory</h1><p className="page-intro">Manage menu categories, recipes and ingredient stock.</p></div></div>
      {loadError && <p role="alert" className="notice">{loadError}</p>}
      {loading ? <LoadingSkeleton lines={5} /> : <>
        {lowStock.length > 0 && <section className="stock-alert" aria-label="Low inventory alert"><strong>Low stock</strong><span>{lowStock.map((entry) => entry.name).join(", ")} {lowStock.length === 1 ? "is" : "are"} at or below the configured threshold.</span></section>}
        <div className="admin-form-grid">
          <form onSubmit={saveCategory}>
            <h2>{editingCategoryId ? "Edit category" : "Create category"}</h2>
            <label>Name<input value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} required /></label>
            <label>Description<input value={category.description} onChange={(event) => setCategory({ ...category, description: event.target.value })} maxLength="500" /></label>
            <label>Banner URL<input type="url" value={category.bannerUrl} onChange={(event) => setCategory({ ...category, bannerUrl: event.target.value })} /></label>
            <label>Display order<input type="number" min="0" value={category.displayOrder} onChange={(event) => setCategory({ ...category, displayOrder: Number(event.target.value) })} /></label>
            <label className="checkbox-label"><input type="checkbox" checked={category.isActive} onChange={(event) => setCategory({ ...category, isActive: event.target.checked })} /> Visible to customers</label>
            <div className="form-actions"><button type="submit" disabled={saving}>{editingCategoryId ? "Save category" : "Create category"}</button>{editingCategoryId && <button className="secondary-action" type="button" onClick={() => { setEditingCategoryId(null); setCategory(initialCategory); }}>Cancel</button>}</div>
          </form>
          <form onSubmit={saveIngredient}>
            <h2>{editingIngredientId ? "Edit ingredient" : "Add ingredient"}</h2>
            <label>Name<input value={ingredient.name} onChange={(event) => setIngredient({ ...ingredient, name: event.target.value })} required /></label>
            <label>Unit<select value={ingredient.unit} onChange={(event) => setIngredient({ ...ingredient, unit: event.target.value })}><option value="g">Grams (g)</option><option value="ml">Millilitres (ml)</option><option value="pcs">Pieces (pcs)</option></select></label>
            <label>Stock on hand<input type="number" min="0" step="0.01" value={ingredient.stockQty} onChange={(event) => setIngredient({ ...ingredient, stockQty: Number(event.target.value) })} required /></label>
            <label>Reorder threshold<input type="number" min="0" step="0.01" value={ingredient.reorderThreshold} onChange={(event) => setIngredient({ ...ingredient, reorderThreshold: Number(event.target.value) })} required /></label>
            <label>Cost per unit<input type="number" min="0" step="0.01" value={ingredient.costPerUnit} onChange={(event) => setIngredient({ ...ingredient, costPerUnit: Number(event.target.value) })} required /></label>
            <div className="form-actions"><button type="submit" disabled={saving}>{editingIngredientId ? "Save ingredient" : "Add ingredient"}</button>{editingIngredientId && <button className="secondary-action" type="button" onClick={() => { setEditingIngredientId(null); setIngredient(initialIngredient); }}>Cancel</button>}</div>
          </form>
          <form onSubmit={saveItem} aria-labelledby="menu-item-editor">
            <h2 id="menu-item-editor" ref={itemEditor} tabIndex={-1}>{editingItemId ? "Edit menu item" : "Create menu item"}</h2>
            <label>Category<select value={item.categoryId} onChange={(event) => setItem({ ...item, categoryId: event.target.value })} required><option value="">Select a category</option>{adminCategories.map((entry) => <option value={entry._id} key={entry._id}>{entry.name}{entry.isActive === false ? " (hidden)" : ""}</option>)}</select></label>
            <label>Name<input value={item.name} onChange={(event) => setItem({ ...item, name: event.target.value })} required /></label>
            <label>Description<textarea rows="2" value={item.description} onChange={(event) => setItem({ ...item, description: event.target.value })} maxLength="1000" /></label>
            <label>Image URL<input type="url" value={item.imageUrl} onChange={(event) => setItem({ ...item, imageUrl: event.target.value })} /></label>
            <div className="inline-fields"><label>Price<input type="number" min="0" step="0.01" value={item.price} onChange={(event) => setItem({ ...item, price: Number(event.target.value) })} required /></label><label>GST %<input type="number" min="0" max="100" step="0.01" value={item.taxRate} onChange={(event) => setItem({ ...item, taxRate: Number(event.target.value) })} required /></label></div>
            <label>Reward points<input type="number" min="0" value={item.rewardPoints} onChange={(event) => setItem({ ...item, rewardPoints: Number(event.target.value) })} /></label>
            <fieldset><legend>Recipe ingredients</legend>
              {item.recipe.map((line, index) => <div className="recipe-line" key={`${line.ingredientId}-${index}`}><select aria-label={`Recipe ingredient ${index + 1}`} value={line.ingredientId} onChange={(event) => updateRecipe(index, "ingredientId", event.target.value)}><option value="">Select ingredient</option>{ingredients.map((entry) => <option value={entry._id} key={entry._id}>{entry.name}</option>)}</select><input type="number" min="0" step="0.01" value={line.qtyRequired} onChange={(event) => updateRecipe(index, "qtyRequired", Number(event.target.value))} aria-label={`Quantity for recipe ingredient ${index + 1}`} /><button type="button" className="icon-button" aria-label="Remove recipe ingredient" onClick={() => removeRecipeLine(index)}>×</button></div>)}
              <button type="button" className="secondary-action" onClick={addRecipeLine} disabled={ingredients.length === 0}>Add recipe ingredient</button>
            </fieldset>
            <label className="checkbox-label"><input type="checkbox" checked={item.isActive} onChange={(event) => setItem({ ...item, isActive: event.target.checked })} /> Available to customers</label>
            <div className="form-actions"><button type="submit" disabled={saving || updatingItems}>{editingItemId ? "Save item" : "Create item"}</button>{editingItemId && <button className="secondary-action" type="button" onClick={() => { setItem(initialItem); setEditingItemId(null); }}>Cancel edit</button>}</div>
          </form>
        </div>

        <section className="management-section" aria-labelledby="admin-menu-categories">
          <div className="page-heading-row">
            <h2 id="admin-menu-categories">Categories &amp; menu items</h2>
            <button className="secondary-action hidden-menu-toggle" ref={hiddenToggle} type="button" aria-pressed={showHidden} onClick={() => setShowHidden((current) => !current)}>
              Show hidden items <span>({hiddenCount})</span>
            </button>
          </div>
          {showHidden && hiddenCount === 0 && <p className="empty-state">There are no hidden items.</p>}
          {adminCategories.length === 0 && <p className="empty-state">No categories have been created.</p>}
          <div className="admin-menu-groups">
            {adminCategories.map((entry) => (
              <section key={entry._id} className="admin-menu-group" aria-labelledby={`menu-category-${entry._id}`}>
                <header className="admin-menu-category">
                  {entry.bannerUrl && <ContentImage src={entry.bannerUrl} />}
                  <div>
                    <h3 id={`menu-category-${entry._id}`}>{entry.name}</h3>
                    {entry.description && <p>{entry.description}</p>}
                    <small>{entry.isActive ? "Visible category" : "Hidden category"}</small>
                  </div>
                  <div className="card-actions">
                    <button className="secondary-action" type="button" disabled={saving || updatingItems} onClick={() => editCategory(entry)}>Edit category</button>
                    <button className="secondary-action" type="button" disabled={saving || updatingItems} onClick={() => deleteCategory(entry)}>Delete category</button>
                  </div>
                </header>
                <CategoryItems items={itemsByCategory.get(entry._id) || []} categoryHidden={entry.isActive === false} {...menuActions} />
              </section>
            ))}
            {uncategorizedItems.length > 0 && <section className="admin-menu-group" aria-labelledby="uncategorized-menu-items">
              <h3 id="uncategorized-menu-items">Items without a category</h3>
              <p className="page-intro">Assign these items to a category before offering them to customers.</p>
              <CategoryItems items={uncategorizedItems} categoryHidden {...menuActions} />
            </section>}
          </div>
        </section>
        <section className="management-section"><div className="page-heading-row"><h2>Ingredient stock</h2><span>{ingredients.length} ingredient{ingredients.length === 1 ? "" : "s"}</span></div>
          {ingredients.length === 0 ? <p className="empty-state">No ingredients have been added yet.</p> : <div className="inventory-list">{ingredients.map((entry) => <p className={entry.stockQty <= entry.reorderThreshold ? "is-low" : ""} key={entry._id}><span>{entry.name}<small>{entry.reorderThreshold} {entry.unit} reorder point, {entry.costPerUnit} cost/unit</small></span><strong>{entry.stockQty} {entry.unit}</strong><span className="inventory-actions"><button type="button" onClick={() => editIngredient(entry)}>Edit</button><button type="button" onClick={(event) => { event.currentTarget.focus(); openRestock(entry); }}>Restock</button></span></p>)}</div>}
        </section>
        {restock && (
          <Modal labelledBy="restock-title" onClose={() => { if (!saving) setRestock(null); }}>
            <form className="modal-form" onSubmit={submitRestock}>
              <h2 id="restock-title">Restock {restock.ingredient.name}</h2>
              <label>Quantity ({restock.ingredient.unit})<input type="number" min="0.01" step="0.01" value={restock.quantity} onChange={(event) => setRestock({ ...restock, quantity: event.target.value })} required /></label>
              <label>Cost per unit<input type="number" min="0" step="0.01" value={restock.unitCost} onChange={(event) => setRestock({ ...restock, unitCost: event.target.value })} required /></label>
              <div className="modal-actions">
                <button type="submit" disabled={saving}>{saving ? "Saving…" : "Confirm restock"}</button>
                <button type="button" disabled={saving} onClick={() => setRestock(null)}>Cancel</button>
              </div>
            </form>
          </Modal>
        )}
      </>}
      {pendingDelete && (
        <Modal labelledBy="delete-menu-title" describedBy="delete-menu-note" onClose={() => { if (!updatingItems) setPendingDelete(null); }}>
          <h2 id="delete-menu-title">Delete {pendingDelete.name}?</h2>
          <p id="delete-menu-note">This removes the item from the menu and the hidden list. Previous orders and invoices keep their original details.</p>
          <div className="modal-actions">
            <button className="secondary-action" type="button" disabled={updatingItems} onClick={() => setPendingDelete(null)}>Cancel</button>
            <button className="menu-delete-confirm" type="button" disabled={updatingItems} onClick={deleteItem}>{updatingItems ? "Deleting…" : "Delete item"}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function CategoryItems({ items, categoryHidden, showHidden, busy, onEdit, onVisibility, onDelete }) {
  const listed = showHidden ? items : items.filter((item) => item.isActive !== false);
  const hiddenCount = items.filter((item) => item.isActive === false).length;

  return (
    <>
      {!showHidden && hiddenCount > 0 && <p className="menu-hidden-count">{hiddenCount} hidden {hiddenCount === 1 ? "item" : "items"}</p>}
      {listed.length === 0 ? <p className="empty-state">{items.length ? "No enabled items in this category." : "No menu items in this category yet."}</p> : (
        <ul className="admin-menu-items">
          {listed.map((item) => (
            <li key={item._id} className="admin-menu-item">
              {item.imageUrl && <ContentImage src={item.imageUrl} />}
              <div className="admin-menu-item-details">
                <h4>{item.name}</h4>
                {item.description && <p>{item.description}</p>}
                <div className="admin-menu-item-meta">
                  <strong>{priceFormat.format(item.price)}</strong>
                  <span className="status">{item.isActive === false ? "Hidden" : categoryHidden ? "Category unavailable" : "Available"}</span>
                </div>
              </div>
              <div className="card-actions">
                <button type="button" disabled={busy} onClick={() => onEdit(item)}>Edit</button>
                <button className="secondary-action" type="button" disabled={busy} onClick={() => onVisibility(item)}>{item.isActive === false ? "Unhide" : "Hide"}</button>
                <button className="secondary-action menu-delete" type="button" disabled={busy} onClick={(event) => onDelete(event, item)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
