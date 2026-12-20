import React, { useEffect, useState } from "react";
import { ApiClient, flat, useTranslation } from "adminjs";
import { FormGroup, FormMessage, Label, Select } from "@adminjs/design-system";
 
const api = new ApiClient();
 
// Multi-select of tags shown on the Post form.
// The selected tag ids are stored in the virtual property "tagIds";
// admin.ts turns them into PostTag rows when the post is saved.
const TagsEdit = ({ property, record, onChange }) => {
  const { translateProperty } = useTranslation();
  const [options, setOptions] = useState([]);
  const [loadFailed, setLoadFailed] = useState(false);
 
  useEffect(() => {
    let cancelled = false;
 
    api
      .searchRecords({ resourceId: "Tag", query: "" })
      .then((records) => {
        if (cancelled) return;
        setOptions(records.map((r) => ({ value: Number(r.id), label: r.title })));
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
 
    return () => {
      cancelled = true;
    };
  }, []);
 
  const raw = flat.get(record.params, property.path);
  const selectedIds = Array.isArray(raw) ? raw.map(Number) : [];
 
  // fall back to "Tag <id>" so a selected tag never silently disappears
  const value = selectedIds.map(
    (id) => options.find((o) => o.value === id) ?? { value: id, label: `Tag ${id}` }
  );
 
  const error = record.errors?.[property.path];
 
  return (
    <FormGroup error={Boolean(error)}>
      <Label required>{translateProperty(property.label, property.resourceId)}</Label>
      <Select
        isMulti
        value={value}
        options={options}
        placeholder="Choose one or more tags..."
        onChange={(selected) =>
          onChange(property.path, (selected || []).map((option) => option.value))
        }
      />
      {error && <FormMessage>{error.message}</FormMessage>}
      {loadFailed && <FormMessage>Could not load the tag list.</FormMessage>}
    </FormGroup>
  );
};
 
export default TagsEdit;
 