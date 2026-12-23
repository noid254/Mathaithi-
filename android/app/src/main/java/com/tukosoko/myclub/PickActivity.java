package com.tukosoko.myclub;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.TypedArray;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * MyClub's first screen. A fan picks their team once; the app then turns on that team's home-screen entry
 * (its crest and name, packed in the app) and turns off the MyClub one, and opens the team's site.
 * Opening myclub://pick (the "Change team" link on a team's site) shows the picker again.
 */
public class PickActivity extends Activity {
    static final String PREFS = "myclub", KEY = "team";
    static final String CLS = PickActivity.class.getPackage().getName();

    static String siteFor(Activity a, String team) {
        if (team == null) return null;
        String[] ids = a.getResources().getStringArray(R.array.team_ids), sites = a.getResources().getStringArray(R.array.team_sites);
        for (int i = 0; i < ids.length; i++) if (ids[i].equals(team)) return sites[i];
        return null;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        boolean change = getIntent() != null && getIntent().getData() != null;
        String chosen = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY, null);
        if (!change && siteFor(this, chosen) != null) { open(chosen, false); return; }
        setContentView(picker(chosen));
    }

    private int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    private View picker(String chosen) {
        String[] ids = getResources().getStringArray(R.array.team_ids), names = getResources().getStringArray(R.array.team_names);
        TypedArray crests = getResources().obtainTypedArray(R.array.team_crests);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(24), dp(48), dp(24), dp(32));

        TextView brand = new TextView(this);
        brand.setText(R.string.app_name); brand.setTextColor(Color.rgb(120, 200, 160)); brand.setTextSize(16); brand.setAllCaps(true); brand.setLetterSpacing(0.12f);
        col.addView(brand);
        TextView title = new TextView(this);
        title.setText(R.string.pick_title); title.setTextColor(Color.WHITE); title.setTextSize(32); title.setPadding(0, dp(6), 0, dp(8));
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        col.addView(title);
        TextView sub = new TextView(this);
        sub.setText(R.string.pick_sub); sub.setTextColor(Color.rgb(170, 170, 180)); sub.setTextSize(15); sub.setPadding(0, 0, 0, dp(20));
        col.addView(sub);

        for (int i = 0; i < ids.length; i++) {
            final String id = ids[i];
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL); row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(14), dp(12), dp(14), dp(12));
            GradientDrawable bg = new GradientDrawable(); bg.setCornerRadius(dp(16)); bg.setColor(Color.rgb(26, 26, 34));
            if (id.equals(chosen)) bg.setStroke(dp(2), Color.rgb(120, 200, 160));
            row.setBackground(bg);
            ImageView img = new ImageView(this); img.setImageDrawable(crests.getDrawable(i)); img.setAdjustViewBounds(true);
            row.addView(img, new LinearLayout.LayoutParams(dp(56), dp(56)));
            TextView name = new TextView(this);
            name.setText(names[i]); name.setTextColor(Color.WHITE); name.setTextSize(19); name.setPadding(dp(16), 0, 0, 0);
            name.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            row.addView(name, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            row.setClickable(true); row.setFocusable(true);
            row.setContentDescription(names[i]);
            row.setOnClickListener(v -> open(id, true));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.bottomMargin = dp(12);
            col.addView(row, lp);
        }
        crests.recycle();

        TextView note = new TextView(this);
        note.setText(R.string.pick_note); note.setTextColor(Color.rgb(130, 130, 140)); note.setTextSize(13); note.setPadding(0, dp(8), 0, 0);
        col.addView(note);

        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Color.rgb(11, 11, 15));
        sv.addView(col);
        return sv;
    }

    private void open(String id, boolean picked) {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        boolean moved = !id.equals(p.getString(KEY, null));
        p.edit().putString(KEY, id).apply();
        PackageManager pm = getPackageManager();
        String pkg = getPackageName();
        for (String t : getResources().getStringArray(R.array.team_ids)) {
            pm.setComponentEnabledSetting(new ComponentName(pkg, CLS + ".Team_" + t),
                    t.equals(id) ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP);
        }
        pm.setComponentEnabledSetting(new ComponentName(pkg, CLS + ".MyClub"), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        if (picked && moved) {
            int i = java.util.Arrays.asList(getResources().getStringArray(R.array.team_ids)).indexOf(id);
            Toast.makeText(this, getString(R.string.pick_moved, getResources().getStringArray(R.array.team_names)[i]), Toast.LENGTH_LONG).show();
        }
        Intent go = new Intent(Intent.ACTION_MAIN);
        go.setComponent(new ComponentName(pkg, CLS + ".Team_" + id));
        go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        startActivity(go);
        finish();
    }
}
