import { useEffect, useState } from "react";
import { CalendarRange, Plus, Trash2, Power, PowerOff } from "lucide-react";
import Layout from "../../components/Layout";
import { PageHeader, Field, Button, EmptyState } from "../../components/ui";
import {
  createAcademicYear,
  deleteAcademicYear,
  getAcademicYears,
  updateAcademicYear,
} from "../../services/academicYears";

export default function AcademicYearManagement() {
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState(null);
  const [success, setSuccess] = useState("");
  const activeYearsCount = academicYears.filter((item) => item.is_active).length;

  async function loadYears() {
    setLoading(true);
    setError("");
    try {
      const items = await getAcademicYears();
      setAcademicYears(items || []);
    } catch (loadError) {
      console.error("Failed to load academic years:", loadError);
      setError(loadError?.message || "Unable to load academic years.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadYears();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      if (!label.trim()) {
        throw new Error("Academic year is required.");
      }

      await createAcademicYear({ label, is_active: true, sort_order: academicYears.length });
      setLabel("");
      setSuccess("Academic year added successfully.");
      await loadYears();
    } catch (createError) {
      console.error("Failed to create academic year:", createError);
      setError(createError?.message || "Unable to create academic year.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item) {
    try {
      await updateAcademicYear(item.id, { is_active: !item.is_active });
      await loadYears();
    } catch (toggleError) {
      console.error("Failed to update academic year:", toggleError);
      setError(toggleError?.message || "Unable to update academic year.");
    }
  }

  async function handleDelete(item) {
    const confirmed = window.confirm(`Delete "${item.label}" from the academic-year list?`);
    if (!confirmed) return;

    setDeleteError(null);
    setError("");
    setSuccess("");
    try {
      await deleteAcademicYear(item.id);
      await loadYears();
      setSuccess(`"${item.label}" was removed.`);
    } catch (deleteFailure) {
      console.error("Failed to delete academic year:", deleteFailure);
      setDeleteError({
        id: item.id,
        message: deleteFailure?.message || "Unable to delete academic year.",
      });
    }
  }

  return (
    <Layout>
      <div className="academic-years-page">
        <PageHeader
          eyebrow="Administration / Calendar"
          title="Academic Year Setup"
          description="Manage the academic terms used across submissions and document review."
        />

        <section className="card academic-year-panel academic-year-create-panel" aria-labelledby="academic-year-create-title">
          <div className="academic-year-panel-heading">
            <span className="academic-year-heading-icon"><CalendarRange size={21} /></span>
            <div>
              <span className="academic-year-kicker">Calendar settings</span>
              <h2 id="academic-year-create-title">Add an academic year</h2>
              <p>Use a consistent label, such as 2025-2026.</p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="academic-year-form">
            <Field label="Academic year label">
              <input
                className="input"
                placeholder="e.g. 2025-2026"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={saving} className="academic-year-submit">
              <Plus size={16} />
              {saving ? "Saving..." : "Add academic year"}
            </Button>
          </form>

          {error && <div className="alert alert-danger academic-year-message" role="alert">{error}</div>}
          {success && <div className="alert alert-success academic-year-message" role="status">{success}</div>}
        </section>

        <section className="card academic-year-panel academic-year-list-panel" aria-labelledby="academic-year-list-title">
          <div className="academic-year-list-heading">
            <div>
              <span className="academic-year-kicker">Your calendar</span>
              <h2 id="academic-year-list-title">Available academic years</h2>
            </div>
            <div className="academic-year-summary" aria-label={`${academicYears.length} total years, ${activeYearsCount} active`}>
              <span><strong>{academicYears.length}</strong> {academicYears.length === 1 ? "year" : "years"}</span>
              <span><strong>{activeYearsCount}</strong> active</span>
            </div>
          </div>

          {loading ? (
            <p className="page-loading">Loading academic years...</p>
          ) : academicYears.length === 0 ? (
            <EmptyState icon={CalendarRange} title="No academic years configured">
              Add the first academic term to start using the organized dropdown in submissions and OCR review.
            </EmptyState>
          ) : (
            <div className="table-wrap academic-year-table-wrap">
              <table className="table academic-year-table">
                <thead>
                  <tr>
                    <th>Academic year</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {academicYears.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="academic-year-name">
                          <CalendarRange size={16} aria-hidden="true" />
                          {item.label}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${item.is_active ? "badge-success" : "badge-neutral"}`}>
                          <span className="academic-year-status-dot" />
                          {item.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="academic-year-actions">
                          <button
                            type="button"
                            className={`btn btn-sm academic-year-action academic-year-toggle ${item.is_active ? "is-active" : "is-inactive"}`}
                            onClick={() => handleToggleActive(item)}
                          >
                            {item.is_active ? <PowerOff size={14} /> : <Power size={14} />}
                            {item.is_active ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm academic-year-action academic-year-delete"
                            onClick={() => handleDelete(item)}
                          >
                            <Trash2 size={14} />
                            Delete
                          </button>
                        </div>
                        {deleteError?.id === item.id && (
                          <div className="alert alert-danger" role="alert" style={{ marginTop: 8 }}>
                            {deleteError.message}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
